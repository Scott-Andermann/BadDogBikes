import { judgeCompliance } from './compliance'
import { createSimulatedClock } from './simulated-clock'
import { buildPlan } from './plan'
import { startRide } from './ride-engine'
import type { TrainerClock, TrainerTelemetry } from './trainer-link'
import { createSimulatedTrainer, type SimulatedTrainerProfile } from './trainer-simulator'

async function setup(
  profile: SimulatedTrainerProfile = 'perfect',
  onFinish?: () => void,
  interruptStart = false,
) {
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
  const unsubscribeConnection = jest.fn()
  const subscribeConnection = trainer.subscribeConnectionState
  jest.spyOn(trainer, 'subscribeConnectionState').mockImplementation((listener) => {
    unsubscribeConnection.mockImplementation(subscribeConnection(listener))
    return unsubscribeConnection
  })
  const unsubscribeTelemetry = jest.fn()
  const subscribeTelemetry = trainer.subscribeTelemetry
  jest.spyOn(trainer, 'subscribeTelemetry').mockImplementation((listener) => {
    deliver = listener
    unsubscribeTelemetry.mockImplementation(subscribeTelemetry(listener))
    return unsubscribeTelemetry
  })
  const plan = buildPlan({ levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 })
  if (interruptStart) {
    setTarget.mockImplementationOnce(() => {
      void trainer.disconnect()
      void trainer.connect(device.id)
    })
  }
  const ride = startRide(plan, trainer, clock, onFinish)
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
    unsubscribeConnection,
    unsubscribeTelemetry,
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

test.each(['completed', 'forfeit'] as const)(
  'freezes received samples at the %s delivery cutoff',
  async (outcome) => {
    const { advance, deliver, delay, ride } = await setup()
    advance(362_000)
    deliver({ timestampMs: 372_000, powerWatts: 171, cadenceRpm: 81 })
    deliver({ timestampMs: 372_000, powerWatts: 172, cadenceRpm: 82 })
    if (outcome === 'completed') advance(1_438_000)
    else ride.forfeit()

    const result = ride.getSnapshot()
    expect(result.status).toBe(outcome)
    expect(result.challenges[0]?.samples.filter(({ powerWatts }) => powerWatts < 180)).toEqual([
      { timestampMs: 362_000, powerWatts: 171, cadenceRpm: 81, targetWatts: 190 },
      { timestampMs: 362_000, powerWatts: 172, cadenceRpm: 82, targetWatts: 190 },
    ])
    deliver({ timestampMs: 372_000, powerWatts: 173, cadenceRpm: 83 })
    delay(1)
    deliver({ timestampMs: 371_999, powerWatts: 174, cadenceRpm: 84 })
    expect(ride.getSnapshot()).toEqual(result)
  },
)

test.each(['completed', 'forfeit'] as const)(
  'notifies once after releasing both subscriptions on %s without snapshot polling',
  async (outcome) => {
    const releasesAtFinish: number[][] = []
    const onFinish = jest.fn(() => {
      releasesAtFinish.push([
        unsubscribeConnection.mock.calls.length,
        unsubscribeTelemetry.mock.calls.length,
        timers.size,
      ])
    })
    const { advance, ride, timers, unsubscribeConnection, unsubscribeTelemetry } = await setup(
      'perfect',
      onFinish,
    )
    expect(onFinish).not.toHaveBeenCalled()
    if (outcome === 'completed') advance(1_800_000)
    else ride.forfeit()

    expect(releasesAtFinish).toEqual([[1, 1, 1]])
    ride.forfeit()
    advance(1000)
    expect(ride.getSnapshot().status).toBe(outcome)
    expect(onFinish).toHaveBeenCalledTimes(1)
  },
)

test('keeps the telemetry delivery that discovers natural completion', async () => {
  const { advance, delay, deliver, ride } = await setup()
  advance(1_560_000)
  delay(240_000)
  deliver({ timestampMs: 1_569_999, powerWatts: 171, cadenceRpm: 81 })
  const result = ride.getSnapshot()
  expect(result.status).toBe('completed')
  expect(result.challenges[1]?.samples).toContainEqual({
    timestampMs: 1_559_999,
    powerWatts: 171,
    cadenceRpm: 81,
    targetWatts: 190,
  })
})

test('a disconnect during target dispatch leaves the new Challenge paused', async () => {
  const { advance, ride, setTarget, trainer, deliver, timers, delay } = await setup()
  setTarget.mockImplementationOnce(() => {
    delay(40)
    void trainer.disconnect()
  })
  advance(361_000)
  deliver({ timestampMs: 371_000, powerWatts: 190, cadenceRpm: 90 })
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', phaseRiddenMs: 0 })
  expect(timers.size).toBe(0)
  ride.forfeit()
  expect(ride.getSnapshot().challenges).toMatchObject([{ riddenMs: 0, samples: [] }])
})

test('requires resume after a brief outage during initial dispatch', async () => {
  const { advance, ride } = await setup('perfect', undefined, true)
  advance(1_000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: true, riddenMs: 0 })
  ride.resume()
  advance(1_000)
  expect(ride.getSnapshot().riddenMs).toBe(1_000)
})

test.each([
  [290, 300],
  [301, 301],
])(
  'keeps a %i W Plan target within the Surge cap without lowering the Plan',
  async (base, expected) => {
    const clock = createSimulatedClock()
    const trainer = createSimulatedTrainer(clock, 'perfect')
    const [device] = await trainer.scan()
    if (!device) throw new Error('Simulated Trainer missing')
    await trainer.connect(device.id)
    const setTarget = jest.spyOn(trainer, 'setTargetWatts')
    const ride = startRide(
      {
        ftpWatts: 200,
        drills: [],
        phases: [
          { kind: 'challenge', durationMs: 100_000, targetWatts: base },
          { kind: 'recovery', durationMs: 10_000, targetWatts: 100 },
          { kind: 'challenge', durationMs: 100_000, targetWatts: base },
        ],
      },
      trainer,
      clock,
    )
    expect(ride.surge()).toBe(base < expected)
    expect(setTarget).toHaveBeenLastCalledWith(expected)
    if (base === expected) {
      expect(ride.getSnapshot().surgeChargesRemaining).toBe(2)
      return
    }

    void trainer.disconnect()
    clock.advanceBy(60_000)
    expect(ride.getSnapshot()).toMatchObject({ status: 'paused', surgeRemainingMs: 30_000 })
    await trainer.connect(device.id)
    expect(ride.surge()).toBe(false)
    ride.resume()
    clock.advanceBy(30_000)
    expect(setTarget).toHaveBeenLastCalledWith(base)
    expect(ride.surge()).toBe(true)
    clock.advanceBy(30_000)
    expect(ride.surge()).toBe(false)
    expect(ride.getSnapshot().surgeChargesRemaining).toBe(0)
    clock.advanceBy(50_000)
    expect(ride.getSnapshot().surgeChargesRemaining).toBe(2)
    expect(ride.surge()).toBe(true)
  },
)

test('a passing Challenge earns no Surge credit when telemetry stays at Plan watts', async () => {
  const { advance, ride, setTarget } = await setup()
  advance(370_000)
  setTarget.mockImplementationOnce(() => {})
  expect(ride.surge()).toBe(true)
  advance(500_000)

  const [challenge] = ride.getSnapshot().challenges
  if (!challenge) throw new Error('Challenge missing')
  expect(judgeCompliance(challenge).outcome).toBe('pass')
  expect(challenge.surgeCompletedWithEffort).toBeUndefined()
  expect(challenge.targetChangeTimesMs).toEqual([370_000, 400_000])
  expect(challenge.samples).toContainEqual({
    timestampMs: 380_000,
    targetWatts: 209,
    powerWatts: 190,
    cadenceRpm: 90,
  })
})

async function finishCappedSurge(readings: readonly { atMs: number; watts: number }[]) {
  const clock = createSimulatedClock()
  const trainer = createSimulatedTrainer(clock, 'perfect')
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer missing')
  await trainer.connect(device.id)
  let deliver: (sample: TrainerTelemetry) => void = () => {}
  jest.spyOn(trainer, 'subscribeTelemetry').mockImplementation((listener) => {
    deliver = listener
    return () => {}
  })
  const ride = startRide(
    {
      ftpWatts: 200,
      drills: [],
      phases: [{ kind: 'challenge', durationMs: 30_000, targetWatts: 296 }],
    },
    trainer,
    clock,
  )
  expect(ride.surge()).toBe(true)
  expect(ride.getSnapshot().targetWatts).toBe(300)
  for (const { atMs, watts } of readings) {
    clock.advanceBy(atMs - clock.nowMs())
    deliver({ timestampMs: atMs, powerWatts: watts, cadenceRpm: 90 })
  }
  clock.advanceBy(30_000 - clock.nowMs())
  const [challenge] = ride.getSnapshot().challenges
  if (!challenge) throw new Error('Challenge missing')
  return challenge
}

test('holding Plan watts earns no effort credit during a capped Surge', async () => {
  const challenge = await finishCappedSurge(
    Array.from({ length: 28 }, (_, index) => ({ atMs: (index + 2) * 1000, watts: 296 })),
  )
  expect(judgeCompliance(challenge).outcome).toBe('pass')
  expect(challenge.surgeCompletedWithEffort).toBeUndefined()
})

test.each([
  ['a lone late reading', [{ atMs: 29_000, watts: 300 }]],
  [
    'a burst of fast readings followed by a gap',
    Array.from({ length: 280 }, (_, index) => ({ atMs: 2000 + index * 10, watts: 300 })),
  ],
])('%s earns no Surge effort credit', async (_, readings) => {
  const challenge = await finishCappedSurge(readings)
  expect(challenge.surgeCompletedWithEffort).toBeUndefined()
})

test('sustained above-Plan effort earns Surge credit despite a short telemetry gap', async () => {
  const challenge = await finishCappedSurge(
    Array.from({ length: 28 }, (_, index) => ({ atMs: (index + 2) * 1000, watts: 300 })).filter(
      ({ atMs }) => atMs !== 14_000 && atMs !== 15_000,
    ),
  )
  expect(challenge.surgeCompletedWithEffort).toBe(true)
})

async function startLateSurgeRide() {
  const clock = createSimulatedClock()
  const trainer = createSimulatedTrainer(clock, 'perfect')
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer missing')
  await trainer.connect(device.id)
  const setTarget = jest.spyOn(trainer, 'setTargetWatts')
  let deliver: (sample: TrainerTelemetry) => void = () => {}
  jest.spyOn(trainer, 'subscribeTelemetry').mockImplementation((listener) => {
    deliver = listener
    return () => {}
  })
  const ride = startRide(
    {
      ftpWatts: 200,
      drills: [],
      phases: [
        { kind: 'challenge', durationMs: 60_000, targetWatts: 190 },
        { kind: 'recovery', durationMs: 10_000, targetWatts: 100 },
      ],
    },
    trainer,
    clock,
  )
  clock.advanceBy(50_000)
  return { clock, deliver, ride, setTarget }
}

test('a Surge tapped 10 s before the Challenge ends is shortened, spends a charge and ends with the Challenge', async () => {
  const { clock, ride, setTarget } = await startLateSurgeRide()
  expect(ride.surge()).toBe(true)
  expect(setTarget).toHaveBeenLastCalledWith(209)
  expect(ride.getSnapshot()).toMatchObject({
    targetWatts: 209,
    surgeChargesRemaining: 1,
    surgeRemainingMs: 10_000,
  })
  clock.advanceBy(10_000)
  expect(ride.getSnapshot()).toMatchObject({
    phaseIndex: 1,
    targetWatts: 100,
    surgeRemainingMs: 0,
    surgeChargesRemaining: 0,
  })
  expect(setTarget).toHaveBeenLastCalledWith(100)
})

test('sustained above-Plan effort through a shortened Surge earns Surge credit', async () => {
  const { clock, deliver, ride } = await startLateSurgeRide()
  expect(ride.surge()).toBe(true)
  for (let atMs = 51_000; atMs < 60_000; atMs += 1_000) {
    clock.advanceBy(atMs - clock.nowMs())
    deliver({ timestampMs: atMs, powerWatts: 209, cadenceRpm: 90 })
  }
  clock.advanceBy(10_000)
  const [challenge] = ride.getSnapshot().challenges
  expect(challenge?.surgeCompletedWithEffort).toBe(true)
})
