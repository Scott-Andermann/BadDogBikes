import { buildPlan } from '../core/plan'
import { buildRideFit, type RideSample } from '../core/ride-fit'
import { startRide } from '../core/ride-engine'
import { createSimulatedClock } from '../core/simulated-clock'
import { createBluetoothTrainer, type TrainerRadio } from './trainer'

type Events = Parameters<TrainerRadio['openTrainer']>[2]

function testRadio() {
  let events!: Events
  const writes = jest.fn<Promise<void>, [Uint8Array]>().mockResolvedValue(undefined)
  const close = jest.fn().mockResolvedValue(undefined)
  const openTrainer = jest
    .fn<ReturnType<TrainerRadio['openTrainer']>, Parameters<TrainerRadio['openTrainer']>>()
    .mockImplementation(async (_id, _signal, callbacks) => {
      events = callbacks
      return { write: writes, close }
    })
  const radio = { openTrainer, scan: jest.fn(), openHeartRate: jest.fn() }
  return {
    radio,
    close,
    commands: () => writes.mock.calls.map(([bytes]) => [...bytes]),
    ack: (opcode: number, result = 1) => events.indication(Uint8Array.of(0x80, opcode, result)),
    drop: () => events.lost(new Error('Radio dropped')),
    data: (...bytes: number[]) => events.data(Uint8Array.from(bytes)),
  }
}

const flush = () => jest.advanceTimersByTimeAsync(0)

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

async function connected(fake: ReturnType<typeof testRadio>) {
  const link = createBluetoothTrainer(fake.radio)
  const opening = link.connect('trainer')
  await flush()
  expect(fake.commands()).toEqual([[0]])
  fake.ack(0)
  await flush()
  expect(fake.commands()).toEqual([[0], [7]])
  fake.ack(7)
  await opening
  return link
}

test('waits for indications, retries a rejected target and coalesces updates while busy', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  link.setControl({ kind: 'erg', watts: 220 })
  link.setControl({ kind: 'erg', watts: 200 })
  link.setControl({ kind: 'erg', watts: 150 })
  await flush()
  expect(fake.commands().slice(2)).toEqual([[5, 220, 0]])

  fake.ack(5)
  await flush()
  expect(fake.commands().slice(2)).toEqual([
    [5, 220, 0],
    [5, 150, 0],
  ])
  fake.ack(5, 4)
  await jest.advanceTimersByTimeAsync(250)
  expect(fake.commands().at(-1)).toEqual([5, 150, 0])
  fake.ack(5)
  await flush()
  link.setControl({ kind: 'erg', watts: 150 })
  await flush()
  expect(fake.commands()).toHaveLength(5)
})

test('reopens the link after a missing indication and reapplies the latest desired control', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const states = jest.fn()
  link.subscribeConnectionState(states)
  link.setControl({ kind: 'erg', watts: 220 })
  await jest.advanceTimersByTimeAsync(800)
  expect(link.getConnectionState()).toBe('disconnected')
  const oldEvents = fake.radio.openTrainer.mock.calls[0]![2]
  link.setControl({ kind: 'slope', slope: -0.035 })
  await jest.advanceTimersByTimeAsync(2000)
  expect(fake.radio.openTrainer.mock.calls.map(([id]) => id)).toEqual(['trainer', 'trainer'])
  oldEvents.indication(Uint8Array.of(0x80, 0, 1))
  await flush()
  expect(fake.commands().at(-1)).toEqual([0])
  fake.ack(0)
  await flush()
  fake.ack(7)
  await flush()
  expect(states.mock.calls.flat()).toEqual(['disconnected', 'connecting', 'connected'])
  expect(fake.commands().at(-1)).toEqual([0x11, 0, 0, 0xa2, 0xfe, 40, 40])

  fake.ack(0x11)
  const closing = link.disconnect()
  await flush()
  expect(fake.commands().at(-1)).toEqual([1])
  expect(fake.close).toHaveBeenCalledTimes(1)
  fake.ack(1)
  await closing
  await jest.advanceTimersByTimeAsync(10000)
  expect(fake.close).toHaveBeenCalledTimes(2)
  expect(fake.radio.openTrainer).toHaveBeenCalledTimes(2)
})

test('timestamps power in the Ride clock and never uses strap readings as trainer samples', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const receive = jest.fn()
  link.subscribeTelemetry(receive)
  link.useClock(() => 42)
  link.setHeartRate(145)
  fake.data(5, 0, 170, 0)
  expect(receive).not.toHaveBeenCalled()
  fake.data(65, 0, 175, 0)
  expect(receive).toHaveBeenCalledWith({
    timestampMs: 42,
    powerWatts: 175,
    cadenceRpm: 85,
    heartRateBpm: 145,
  })
  expect(link.getHeartRate()).toBe(145)
  fake.drop()
  fake.data(65, 0, 250, 0)
  expect(receive).toHaveBeenCalledTimes(1)
})

test('puts the strap reading into each power sample', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const receive = jest.fn()
  link.subscribeTelemetry(receive)
  link.setHeartRate(151)
  // Power, with the trainer's own heart rate of 120: the strap wins.
  fake.data(0x41, 2, 175, 0, 120)
  expect(receive.mock.lastCall![0]).toMatchObject({ heartRateBpm: 151 })

  await jest.advanceTimersByTimeAsync(6000)
  fake.data(65, 0, 175, 0)
  expect('heartRateBpm' in receive.mock.lastCall![0]).toBe(false)

  fake.data(0x41, 2, 175, 0, 120)
  expect(receive.mock.lastCall![0]).toMatchObject({ heartRateBpm: 120 })
})

test.each([0, 29, 251, 300, 65_535])('ignores a heart rate of %i', async (bpm) => {
  const link = await connected(testRadio())
  link.setHeartRate(150)
  link.setHeartRate(bpm)
  expect(link.getHeartRate()).toBe(150)
})

test.each([30, 250])('keeps a heart rate of %i, at the edge of the limits', async (bpm) => {
  const link = await connected(testRadio())
  link.setHeartRate(bpm)
  expect(link.getHeartRate()).toBe(bpm)
})

test('ignores a heart rate outside the limits from the trainer too', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  fake.data(0x41, 2, 175, 0, 150)
  fake.data(0x41, 2, 175, 0, 255)
  expect(link.getHeartRate()).toBe(150)
})

test('keeps a FIT file whole when the trainer reports cadence 300', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const samples: RideSample[] = []
  link.subscribeTelemetry((sample) => samples.push(sample))
  // Cadence (in half rpm) and power in one notification, so a bad cadence must not cost the power.
  for (const rpm of [90, 300, 91]) {
    fake.data(0x45, 0, (rpm * 2) & 0xff, (rpm * 2) >> 8, 175, 0)
    await jest.advanceTimersByTimeAsync(1000)
  }
  expect(() => buildRideFit(Date.UTC(2026, 11, 25), samples)).not.toThrow()
  expect(samples.map((sample) => sample.cadenceRpm)).toEqual([90, 90, 91])
})

test('publishes distance-only notifications without generating a power sample', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const distance = jest.fn()
  const power = jest.fn()
  link.subscribeDistance(distance)
  link.subscribeTelemetry(power)
  fake.data(0x11, 0, 0x34, 0x12, 1)
  expect(distance).toHaveBeenCalledWith(70_196)
  expect(power).not.toHaveBeenCalled()
})

test('a Ride pauses on a real-link drop and waits for the rider after reconnecting', async () => {
  const fake = testRadio()
  const link = await connected(fake)
  const clock = createSimulatedClock()
  link.useClock(clock.nowMs)
  const ride = startRide(
    buildPlan({ levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200, seed: 0 }),
    link,
    clock,
  )
  expect(fake.commands().at(-1)).toEqual([5, 110, 0])
  fake.ack(5)
  clock.advanceBy(1000)

  fake.drop()
  clock.advanceBy(5000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: false, riddenMs: 1000 })
  await flush()
  await jest.advanceTimersByTimeAsync(2000)
  fake.ack(0)
  await flush()
  fake.ack(7)
  await flush()
  expect(fake.commands().at(-1)).toEqual([5, 110, 0])
  fake.ack(5)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: true, riddenMs: 1000 })
  ride.resume()
  clock.advanceBy(1000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'riding', riddenMs: 2000 })
})
