import { createSimulatedClock } from './simulated-clock'
import { startSimulatedRide } from './simulated-ride'

it('shows live Endurance data and scores each completed Challenge once', async () => {
  const clock = createSimulatedClock()
  const ride = await startSimulatedRide(
    { levelType: 'endurance', durationMinutes: 45, depth: 1, ftpWatts: 200 },
    clock,
  )

  clock.advanceBy(301_000)
  expect(ride.getSnapshot()).toMatchObject({
    status: 'riding',
    phase: 'challenge',
    riddenMs: 301_000,
    phaseRemainingMs: 659_000,
    targetWatts: 130,
    telemetry: { powerWatts: 130, cadenceRpm: 90 },
  })

  clock.advanceBy(659_000)
  expect(ride.getSnapshot()).toMatchObject({
    phase: 'recovery',
    challenges: [{ compliance: { outcome: 'pass' }, reward: { grade: 'cyan', bones: 6 } }],
    summary: null,
  })

  clock.advanceBy(1_740_000)
  const completed = ride.getSnapshot()
  expect(completed).toMatchObject({
    status: 'completed',
    riddenMs: 2_700_000,
    summary: { passes: 3, streak: 3, grades: ['cyan', 'cyan', 'gold'], bones: 28 },
  })
  clock.advanceBy(60_000)
  expect(ride.getSnapshot()).toEqual(completed)
})

it.each([
  ['threshold', 'fading', ['grey', 'grey'], 4],
  ['vo2Max', 'perfect', ['cyan', 'cyan', 'magenta', 'gold'], 40],
] as const)('finishes a %s Ride with %s telemetry', async (levelType, profile, grades, bones) => {
  const clock = createSimulatedClock()
  const ride = await startSimulatedRide(
    { levelType, durationMinutes: 30, depth: 1, ftpWatts: 200 },
    clock,
    profile,
  )
  clock.advanceBy(1_800_000)
  const passes = profile === 'perfect' ? 4 : 0
  expect(ride.getSnapshot()).toMatchObject({
    status: 'completed',
    riddenMs: 1_800_000,
    summary: { passes, streak: passes, grades, bones },
  })
})

it('holds ridden time through an outage and a manual pause, then forfeits only unfinished work', async () => {
  const clock = createSimulatedClock()
  const ride = await startSimulatedRide(
    { levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 },
    clock,
    'disconnect-reconnect',
  )

  clock.advanceBy(10_000)
  ride.resume()
  expect(ride.getSnapshot()).toMatchObject({
    status: 'paused',
    connected: false,
    riddenMs: 10_000,
    telemetry: null,
  })
  clock.advanceBy(5_000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', connected: true, riddenMs: 10_000 })
  ride.resume()
  clock.advanceBy(350_000)
  expect(ride.getSnapshot()).toMatchObject({ phase: 'challenge', targetWatts: 190 })

  clock.advanceBy(10_000)
  ride.pause()
  clock.advanceBy(120_000)
  expect(ride.getSnapshot()).toMatchObject({ status: 'paused', phaseRiddenMs: 10_000 })
  ride.resume()
  clock.advanceBy(690_000)
  expect(ride.getSnapshot()).toMatchObject({
    phase: 'challenge',
    phaseRiddenMs: 10_000,
    challenges: [{ compliance: { outcome: 'pass' } }],
  })

  ride.forfeit()
  const forfeited = ride.getSnapshot()
  expect(forfeited).toMatchObject({
    status: 'forfeit',
    connected: false,
    telemetry: null,
    summary: { passes: 1, streak: 1, grades: ['cyan'], bones: 6 },
  })
  expect(forfeited.challenges).toHaveLength(1)
  ride.dispose()
  ride.resume()
  clock.advanceBy(1_800_000)
  expect(ride.getSnapshot()).toEqual(forfeited)
})

it('stops all scheduled work at completion even when the screen stops polling', async () => {
  const clock = createSimulatedClock()
  let ticks = 0
  await startSimulatedRide(
    { levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 },
    {
      nowMs: clock.nowMs,
      every: (interval, callback) =>
        clock.every(interval, () => {
          ticks++
          callback()
        }),
    },
  )
  clock.advanceBy(1_800_000)
  const atFinish = ticks
  expect(atFinish).toBeGreaterThan(0)
  clock.advanceBy(5_000)
  expect(ticks).toBe(atFinish)
})

it('awards a Surge win after a full boosted effort and returns to the Plan', async () => {
  const clock = createSimulatedClock()
  const ride = await startSimulatedRide(
    { levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 },
    clock,
  )

  expect(ride.surge()).toBe(false)
  clock.advanceBy(361_000)
  expect(ride.surge()).toBe(true)
  expect(ride.surge()).toBe(false)
  expect(ride.getSnapshot()).toMatchObject({
    targetWatts: 209,
    surgeChargesRemaining: 1,
    surgeRemainingMs: 30_000,
  })
  clock.advanceBy(10_000)
  ride.pause()
  clock.advanceBy(60_000)
  expect(ride.surge()).toBe(false)
  expect(ride.getSnapshot()).toMatchObject({ surgeRemainingMs: 20_000, targetWatts: 209 })
  ride.resume()
  clock.advanceBy(20_000)
  expect(ride.getSnapshot()).toMatchObject({ surgeRemainingMs: 0, targetWatts: 190 })
  clock.advanceBy(478_000)
  expect(ride.surge()).toBe(true)
  expect(ride.getSnapshot()).toMatchObject({ surgeChargesRemaining: 0, surgeRemainingMs: 1_000 })
  clock.advanceBy(1_000)
  expect(ride.getSnapshot().challenges).toMatchObject([
    { surgeWin: true, reward: { grade: 'magenta' } },
  ])
})
