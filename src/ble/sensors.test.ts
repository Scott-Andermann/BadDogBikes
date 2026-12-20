import { createSensors } from './sensors'
import type { TrainerRadio } from './trainer'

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
