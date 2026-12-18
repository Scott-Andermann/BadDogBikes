import { buildPlan } from './plan'
import { startRide } from './ride-engine'
import type { TrainerClock, TrainerTelemetry } from './trainer-link'
import { createSimulatedTrainer, type SimulatedTrainerProfile } from './trainer-simulator'

async function setup(profile: SimulatedTrainerProfile = 'perfect') {
  let nowMs = 10_000
  const timers = new Set<{ next: number; interval: number; callback: () => void }>()
  const clock: TrainerClock = {
    nowMs: () => nowMs,
    every(interval, callback) {
      const timer = { next: nowMs + interval, interval, callback }
      timers.add(timer)
      return () => {
        timers.delete(timer)
      }
    },
  }
  function advance(ms: number) {
    const end = nowMs + ms
    for (;;) {
      const next = Math.min(...Array.from(timers, (timer) => timer.next))
      if (next > end) break
      nowMs = next
      for (const timer of timers) {
        if (timer.next !== next) continue
        timer.next += timer.interval
        timer.callback()
      }
    }
    nowMs = end
  }

  const trainer = createSimulatedTrainer(clock, profile)
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer missing')
  await trainer.connect(device.id)
  const setTarget = jest.spyOn(trainer, 'setTargetWatts')
  let deliver: (sample: TrainerTelemetry) => void = () => {}
  const subscribeTelemetry = trainer.subscribeTelemetry
  jest.spyOn(trainer, 'subscribeTelemetry').mockImplementation((listener) => {
    deliver = listener
    return subscribeTelemetry(listener)
  })
  const plan = buildPlan({ levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 })
  const ride = startRide(plan, trainer, clock)
  return {
    advance,
    deliver,
    delay: (ms: number) => {
      nowMs += ms
    },
    ride,
    setTarget,
    timers,
    trainer,
  }
}

test('runs the Plan to completion and exposes Challenge windows on the ridden timeline', async () => {
  const { advance, ride, setTarget, timers } = await setup()
  advance(359_999)
  expect(ride.getSnapshot()).toMatchObject({ status: 'riding', phaseIndex: 0, riddenMs: 359_999 })
  advance(1)
  expect(ride.getSnapshot()).toMatchObject({ phaseIndex: 1, targetWatts: 190 })
  advance(1_440_000)
  const result = ride.getSnapshot()
  expect(result).toMatchObject({ status: 'completed', phaseIndex: null, riddenMs: 1_800_000 })
  expect(setTarget.mock.calls).toEqual([[110], [190], [100], [190], [90]])
  expect(
    result.challenges.map(({ challengeStartMs, riddenMs, completed }) => [
      challengeStartMs,
      riddenMs,
      completed,
    ]),
  ).toEqual([
    [360_000, 510_000, true],
    [1_050_000, 510_000, true],
  ])
  expect(result.challenges[0]?.samples).toContainEqual({
    timestampMs: 362_000,
    powerWatts: 190,
    cadenceRpm: 90,
    targetWatts: 190,
  })
  expect(result.challenges[0]?.samples.every(({ timestampMs }) => timestampMs < 870_000)).toBe(true)
  expect(timers.size).toBe(1)
})

test('freezes on disconnect and waits for explicit resume after reconnect', async () => {
  const { advance, ride, trainer } = await setup('disconnect-reconnect')
  advance(10_000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: false, riddenMs: 10_000 })
  ride.resume()
  advance(7_000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: true, riddenMs: 10_000 })
  ride.resume()
  advance(350_001)
  expect(ride.getSnapshot()).toMatchObject({
    status: 'riding',
    phaseIndex: 1,
    phaseRiddenMs: 1,
    riddenMs: 360_001,
  })

  await trainer.disconnect()
  advance(5000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', phaseRiddenMs: 1 })
})

test('keeps completed and partial Challenge samples on Forfeit across a manual pause', async () => {
  const { advance, ride, setTarget, timers } = await setup()
  advance(1_053_250)
  ride.pause()
  advance(80_000)
  expect(ride.getSnapshot()).toMatchObject({
    status: 'paused',
    phaseIndex: 3,
    phaseRiddenMs: 3250,
    targetWatts: 190,
  })
  ride.resume()
  advance(1250)
  ride.forfeit()
  const result = ride.getSnapshot()
  expect(result).toMatchObject({ status: 'forfeit', riddenMs: 1_054_500, phaseIndex: null })
  const [completed, partial] = result.challenges
  expect(completed).toMatchObject({ completed: true, riddenMs: 510_000 })
  expect(completed?.samples.length).toBeGreaterThan(0)
  expect(partial).toMatchObject({
    completed: false,
    riddenMs: 4500,
    challengeStartMs: 1_050_000,
    targetChangeTimesMs: [],
  })
  expect(partial?.samples.map(({ timestampMs }) => timestampMs)).toEqual([
    1_051_000, 1_052_000, 1_053_000, 1_054_000,
  ])
  expect(timers.size).toBe(1)
  ride.resume()
  ride.forfeit()
  advance(1_000_000)
  expect(ride.getSnapshot()).toEqual(result)
  expect(setTarget.mock.calls).toEqual([[110], [190], [100], [190]])
})

test('a delayed phase timer starts the next target without crediting time at the previous target', async () => {
  const { delay, ride, setTarget, timers } = await setup()
  const phaseTimer = [...timers].find(({ interval }) => interval === 360_000)
  if (!phaseTimer) throw new Error('Phase timer missing')
  delay(900_000)
  phaseTimer.callback()
  expect(ride.getSnapshot()).toMatchObject({
    phaseIndex: 1,
    riddenMs: 360_000,
    phaseRiddenMs: 0,
    challenges: [],
  })
  expect(setTarget.mock.calls).toEqual([[110], [190]])
})

test('uses capture time for delayed Challenge samples across disconnect and phase changes', async () => {
  const { advance, deliver, ride, trainer } = await setup()
  advance(362_000)
  await trainer.disconnect()
  advance(5000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', phaseIndex: 1, phaseRiddenMs: 2000 })
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer missing')
  await trainer.connect(device.id)
  expect(ride.getSnapshot().status).toBe('paused')
  ride.resume()
  advance(508_500)

  const closed = ride.getSnapshot()
  expect(closed).toMatchObject({ phaseIndex: 2, phaseRiddenMs: 500 })
  deliver({ timestampMs: 884_900, powerWatts: 171, cadenceRpm: 81 })
  deliver({ timestampMs: 371_500, powerWatts: 172, cadenceRpm: 82 })
  deliver({ timestampMs: 374_000, powerWatts: 173, cadenceRpm: 83 })
  deliver({ timestampMs: 885_100, powerWatts: 174, cadenceRpm: 84 })

  const delayed = ride
    .getSnapshot()
    .challenges[0]?.samples.filter(({ powerWatts }) => powerWatts < 180)
  expect(delayed).toEqual([
    { timestampMs: 361_500, powerWatts: 172, cadenceRpm: 82, targetWatts: 190 },
    { timestampMs: 869_900, powerWatts: 171, cadenceRpm: 81, targetWatts: 190 },
  ])
  expect(closed.challenges[0]?.samples.some(({ powerWatts }) => powerWatts < 180)).toBe(false)
})

test.each(['pause', 'disconnect'])(
  'keeps captures at the %s instant in either delivery order',
  async (stop) => {
    const { advance, deliver, ride, trainer } = await setup()
    advance(362_000)
    deliver({ timestampMs: 372_000, powerWatts: 171, cadenceRpm: 81 })
    if (stop === 'pause') ride.pause()
    else await trainer.disconnect()

    advance(5000)
    const [device] = await trainer.scan()
    if (!device) throw new Error('Simulated Trainer missing')
    if (stop === 'disconnect') await trainer.connect(device.id)
    ride.resume()
    advance(1000)
    deliver({ timestampMs: 372_000, powerWatts: 172, cadenceRpm: 82 })
    deliver({ timestampMs: 374_000, powerWatts: 173, cadenceRpm: 83 })
    deliver({ timestampMs: 377_000, powerWatts: 174, cadenceRpm: 84 })
    ride.forfeit()

    expect(
      ride.getSnapshot().challenges[0]?.samples.filter(({ powerWatts }) => powerWatts < 180),
    ).toEqual([
      { timestampMs: 362_000, powerWatts: 171, cadenceRpm: 81, targetWatts: 190 },
      { timestampMs: 362_000, powerWatts: 172, cadenceRpm: 82, targetWatts: 190 },
    ])
  },
)
