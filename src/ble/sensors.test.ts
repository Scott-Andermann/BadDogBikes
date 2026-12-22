import { createSensors } from './sensors'
import type { TrainerDevice } from '../core/trainer-link'
import { PickerClosedError, type SensorKind, type TrainerRadio } from './trainer'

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
          void Promise.resolve().then(() => events.indication(Uint8Array.of(0x80, bytes[0]!, 1)))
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
    expect(sensors.getState().error).toBeNull()
    fake.answer(next)
    await scanning
    await flush()
    expect(sensors.getState()).toMatchObject({
      connection: 'connected',
      trainer: next,
      error: null,
    })
  })

  test('a saved trainer the browser returns reconnects by itself', async () => {
    const { sensors } = await connectedOld()
    expect(sensors.getState().trainer).toEqual(old)
  })
})
