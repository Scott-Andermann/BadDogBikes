import type { BluetoothIssue, BluetoothWatch } from './bluetooth-support'
import { createSensors } from './sensors'
import type { TrainerDevice } from '../core/trainer-link'
import {
  BluetoothUnavailableError,
  PickerClosedError,
  type SensorKind,
  type TrainerRadio,
} from './trainer'

type Opened = Parameters<TrainerRadio['openTrainer']>

/** A radio whose trainers answer every command at once, except `asleep` ones, which never connect. */
function fakeRadio(asleep: string[] = []) {
  const commands: number[][] = []
  const opened: string[] = []
  const radio: TrainerRadio = {
    scan: async (kind) =>
      kind === 'trainer' ? [{ id: 'new', name: 'New trainer' }] : [{ id: 'strap', name: 'Strap' }],
    openTrainer: async (...[id, signal, events]: Opened) => {
      opened.push(id)
      if (asleep.includes(id)) {
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () =>
            reject(new Error('Bluetooth operation cancelled.')),
          ),
        )
      }
      return {
        write: async (bytes) => {
          commands.push([...bytes])
          void Promise.resolve().then(() => events.indication(Uint8Array.of(0x80, bytes[0]!, 1)))
        },
        close: async () => {},
      }
    },
    openHeartRate: async () => async () => {},
  }
  return { radio, commands, opened }
}

const memory = (id?: string) => ({
  load: async () => (id ? { id, name: `${id} trainer` } : undefined),
  save: jest.fn(async () => {}),
})
const flush = () => jest.advanceTimersByTimeAsync(0)

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

test('a finished ride levels the trainer and keeps it connected for the next one', async () => {
  const { radio, commands } = fakeRadio()
  const sensors = createSensors(radio, memory('old'))
  sensors.start()
  await flush()
  const ride = sensors.trainer()!
  ride.link.useClock(() => 42)
  ride.link.setControl({ kind: 'erg', watts: 220 })
  await flush()
  expect(commands.at(-1)).toEqual([5, 220, 0])

  ride.release()
  await flush()
  expect(commands.at(-1)!.slice(0, 5)).toEqual([0x11, 0, 0, 0, 0])
  expect(sensors.trainer()).not.toBeNull()
})

test('a scan gives up on a sleeping remembered trainer, then connects and remembers the chosen one', async () => {
  const { radio, opened } = fakeRadio(['old'])
  const saved = memory('old')
  const sensors = createSensors(radio, saved)
  sensors.start()
  await flush()
  expect(sensors.getState().connection).toBe('connecting')

  const scanning = sensors.scan('trainer')
  await flush()
  await scanning
  expect(sensors.getState()).toMatchObject({
    connection: 'disconnected',
    error: null,
    devices: [{ id: 'new' }],
  })

  await sensors.choose({ id: 'new', name: 'New trainer' })
  await jest.advanceTimersByTimeAsync(10_000)
  expect(opened).toEqual(['old', 'new'])
  expect(saved.save).toHaveBeenCalledWith({ id: 'new', name: 'New trainer' })
  expect(sensors.getState()).toMatchObject({
    connection: 'connected',
    trainer: { id: 'new' },
    devices: [],
  })
})

/** A browser radio: scan is the system picker, answered by whoever calls `answer`. */
function pickerRadio(reacquirable = true) {
  const log: string[] = []
  const held = { reset: false, ack: undefined as (() => void) | undefined }
  const pending: Array<{ resolve(device: TrainerDevice): void; reject(error: Error): void }> = []
  const scan = jest.fn((kind: SensorKind, _signal?: AbortSignal, options?: { all?: boolean }) => {
    log.push(`picker ${kind}${options?.all ? ' all' : ''}`)
    return new Promise<readonly TrainerDevice[]>((resolve, reject) =>
      pending.push({ resolve: (device) => resolve([device]), reject }),
    )
  })
  const radio: TrainerRadio = {
    picker: true,
    scan,
    reacquire: async () => reacquirable,
    openTrainer: async (id, _signal, events) => {
      log.push(`open ${id}`)
      return {
        write: async (bytes) => {
          const ack = () => events.indication(Uint8Array.of(0x80, bytes[0]!, 1))
          if (held.reset && bytes[0] === 0x01) held.ack = ack
          else void Promise.resolve().then(ack)
        },
        close: async () => {
          log.push(`close ${id}`)
        },
      }
    },
    openHeartRate: async (id) => {
      log.push(`strap ${id}`)
      return async () => {}
    },
  }
  return {
    radio,
    log,
    scan,
    /** Holds a trainer's reset, so letting go of it takes as long as the test wants. */
    holdReset: () => {
      held.reset = true
    },
    releaseReset: () => held.ack?.(),
    answer: (device: TrainerDevice) => pending.shift()!.resolve(device),
    closePicker: () =>
      pending.shift()!.reject(new PickerClosedError('The device picker was closed.')),
    fail: (error: Error) => pending.shift()!.reject(error),
  }
}

const old = { id: 'old', name: 'old trainer' }
const next = { id: 'next', name: 'Next trainer' }

async function connectedOld(fake = pickerRadio()) {
  const saved = memory('old')
  const sensors = createSensors(fake.radio, saved)
  sensors.start()
  await flush()
  expect(sensors.getState().connection).toBe('connected')
  fake.log.length = 0
  return { sensors, saved, ...fake }
}

describe('picking a trainer in a browser', () => {
  test('changing trainer opens the picker inside the tap while the old one stays connected, then swaps to the new one without a second tap', async () => {
    const { sensors, saved, scan, answer, log } = await connectedOld()
    const scanning = sensors.scan('trainer')
    expect(scan).toHaveBeenCalledTimes(1)
    expect(sensors.getState().connection).toBe('connected')
    expect(log).toEqual(['picker trainer'])

    answer(next)
    await scanning
    await flush()
    expect(log).toEqual(['picker trainer', 'close old', 'open next'])
    expect(sensors.getState()).toMatchObject({
      connection: 'connected',
      trainer: next,
      devices: [],
      busy: false,
      error: null,
    })
    expect(saved.save).toHaveBeenCalledWith(next)
  })

  test('closing the picker keeps the current trainer and shows no error', async () => {
    const { sensors, closePicker, log } = await connectedOld()
    const scanning = sensors.scan('trainer')
    closePicker()
    await scanning
    await flush()
    expect(log).toEqual(['picker trainer'])
    expect(sensors.getState()).toMatchObject({
      connection: 'connected',
      trainer: old,
      busy: false,
      error: null,
    })
  })

  test('choosing the trainer that is already connected keeps it connected', async () => {
    const { sensors, answer, log } = await connectedOld()
    const scanning = sensors.scan('trainer')
    answer({ id: 'old', name: 'Renamed' })
    await scanning
    await flush()
    expect(log).toEqual(['picker trainer'])
    expect(sensors.getState()).toMatchObject({ connection: 'connected', trainer: old })
  })

  test('"My trainer isn\'t listed" asks the picker for every nearby device', async () => {
    const { sensors, scan, closePicker } = await connectedOld()
    const scanning = sensors.scan('trainer', { all: true })
    expect(scan.mock.calls[0]![2]).toEqual({ all: true })
    closePicker()
    await scanning
  })

  test('another failure is shown, and the current trainer stays', async () => {
    const { sensors, fail } = await connectedOld()
    const scanning = sensors.scan('trainer')
    fail(new Error('No Bluetooth adapter found. Turn Bluetooth on and try again.'))
    await scanning
    expect(sensors.getState()).toMatchObject({
      connection: 'connected',
      error: 'No Bluetooth adapter found. Turn Bluetooth on and try again.',
    })
  })

  test('a heart rate strap chosen in the picker connects without a second tap', async () => {
    const { sensors, answer, log } = await connectedOld()
    const scanning = sensors.scan('heartRate')
    answer({ id: 'strap', name: 'Strap' })
    await scanning
    await flush()
    expect(log).toEqual(['picker heartRate', 'strap strap'])
    expect(sensors.getState()).toMatchObject({ strap: { id: 'strap' }, connection: 'connected' })
  })
})

describe('overlapping changes in a browser', () => {
  const opens = (log: string[]) => log.filter((line) => line.startsWith('open'))
  const y = { id: 'y', name: 'Y' }
  const z = { id: 'z', name: 'Z' }

  test('picking again while the old trainer is still letting go: the latest pick wins', async () => {
    const { sensors, answer, holdReset, releaseReset, log } = await connectedOld()
    holdReset()
    void sensors.scan('trainer')
    answer(y)
    await flush()
    const second = sensors.scan('trainer')
    answer(z)
    await flush()
    releaseReset()
    await second
    await flush()
    expect(opens(log)).toEqual(['open z'])
    expect(sensors.getState()).toMatchObject({ connection: 'connected', trainer: z, error: null })
  })

  test('"Disconnect trainer" during a change cancels the change', async () => {
    const { sensors, answer, holdReset, releaseReset, log } = await connectedOld()
    holdReset()
    void sensors.scan('trainer')
    answer(y)
    await flush()
    const disconnecting = sensors.disconnectTrainer()
    releaseReset()
    await disconnecting
    await flush()
    expect(opens(log)).toEqual([])
    expect(sensors.getState()).toMatchObject({ connection: 'disconnected', trainer: null })
  })

  test('a remembered trainer still being looked up does not reconnect after the rider picked and disconnected', async () => {
    const fake = pickerRadio()
    let release!: () => void
    const loaded = new Promise<void>((resolve) => (release = resolve))
    const sensors = createSensors(fake.radio, {
      load: async () => {
        await loaded
        return old
      },
      save: jest.fn(async () => {}),
    })
    sensors.start()
    void sensors.scan('trainer')
    fake.answer(y)
    await flush()
    await sensors.disconnectTrainer()
    release()
    await flush()
    expect(opens(fake.log)).toEqual(['open y'])
    expect(sensors.getState()).toMatchObject({ connection: 'disconnected', trainer: null })
  })

  test('no second picker opens while a strap is still connecting', async () => {
    const fake = pickerRadio()
    fake.radio.openHeartRate = () => new Promise(() => {})
    const sensors = createSensors(fake.radio, memory())
    void sensors.scan('heartRate')
    fake.answer({ id: 'strap', name: 'Strap' })
    await flush()
    void sensors.scan('trainer')
    expect(fake.scan).toHaveBeenCalledTimes(1)
  })
})

describe('after a reload in a browser', () => {
  test('a saved trainer the browser can no longer reach asks to pair again, not "Connecting…"', async () => {
    const fake = pickerRadio(false)
    const sensors = createSensors(fake.radio, memory('old'))
    sensors.start()
    await flush()
    expect(fake.log).toEqual([])
    expect(sensors.getState().connection).toBe('disconnected')
    expect(sensors.getState().error).toMatch(/pair/i)

    const scanning = sensors.scan('trainer')
    fake.answer(next)
    await scanning
    await flush()
    expect(sensors.getState()).toMatchObject({
      connection: 'connected',
      trainer: next,
      error: null,
    })
  })

  test('closing the picker puts the "pair again" prompt back as it was', async () => {
    const fake = pickerRadio(false)
    const sensors = createSensors(fake.radio, memory('old'))
    sensors.start()
    await flush()
    const prompt = sensors.getState().error
    expect(prompt).toMatch(/pair/i)

    const scanning = sensors.scan('trainer')
    expect(sensors.getState().error).toBe(prompt)
    fake.closePicker()
    await scanning
    expect(sensors.getState()).toMatchObject({ connection: 'disconnected', error: prompt })
  })

  test('a saved trainer the browser returns reconnects by itself', async () => {
    const { sensors } = await connectedOld()
    expect(sensors.getState().trainer).toEqual(old)
  })
})

/** Chrome's picker: fails with each of `failures` in turn, then picks the new trainer. */
function failingPicker(...failures: Error[]) {
  const fake = fakeRadio()
  const radio: TrainerRadio = {
    ...fake.radio,
    picker: true,
    scan: async (...args) => {
      const failure = failures.shift()
      if (failure) throw failure
      return fake.radio.scan(...args)
    },
  }
  return radio
}

/** A stand-in for watching the page, which the test can report from. */
function fakeWatch() {
  let report: (issue: BluetoothIssue | null) => void = () => {}
  const watch: BluetoothWatch = (onChange) => {
    report = onChange
    return () => {}
  }
  return { watch, report: (issue: BluetoothIssue | null) => report(issue) }
}

test('a blocked picker says so, and once Bluetooth is allowed the next scan connects without a reload', async () => {
  const blocked = new BluetoothUnavailableError('blocked', 'Chrome blocked Bluetooth here.')
  const sensors = createSensors(failingPicker(blocked), memory())
  await sensors.scan('trainer')
  expect(sensors.getState()).toMatchObject({ issue: 'blocked', error: null, busy: false })

  await sensors.scan('trainer')
  await flush()
  expect(sensors.getState()).toMatchObject({ issue: null, error: null, connection: 'connected' })
})

test('the message clears by itself when the page can use Bluetooth again', async () => {
  const page = fakeWatch()
  const off = new BluetoothUnavailableError('off', 'No Bluetooth adapter found.')
  const sensors = createSensors(failingPicker(off), memory(), page.watch)

  page.report('unavailable')
  expect(sensors.getState().issue).toBe('unavailable')
  // A click learns more than the page could: Bluetooth is off.
  await sensors.scan('trainer')
  expect(sensors.getState().issue).toBe('off')

  page.report(null)
  expect(sensors.getState().issue).toBeNull()
})

test('a browser without Bluetooth still says why', () => {
  const page: BluetoothWatch = (onChange) => {
    onChange('browser')
    return () => {}
  }
  expect(createSensors(null, memory(), page).getState().issue).toBe('browser')
})
