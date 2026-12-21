import { createLapTimer } from './lapTimer'
import { createRace, dogOf, stepRace } from './raceSim'

it('times each player crossing between ticks and stops counting during the finish coast', () => {
  const timer = createLapTimer(30, 3)
  let race = createRace(90, 1)
  for (let i = 0; i < 300; i++) {
    const next = stepRace(race, 0.1, 1)
    timer.record(race, next)
    race = next
  }
  expect(timer.times).toHaveLength(3)
  expect(timer.times[0]).toBeGreaterThan(timer.times[1]!)
  expect(timer.times.reduce((sum, seconds) => sum + seconds, 0)).toBeCloseTo(
    dogOf(race).finishedAt!,
    8,
  )
})

it('interpolates a crossing inside a tick and skips the unfinished lap', () => {
  const timer = createLapTimer(100, 2)
  const race = createRace(200, 1)
  const before = {
    ...race,
    t: 10,
    racers: [{ ...dogOf(race), meters: 97 }, ...race.racers.slice(1)],
  }
  const after = {
    ...before,
    t: 11,
    racers: [{ ...dogOf(race), meters: 109 }, ...race.racers.slice(1)],
  }
  timer.record(before, after)
  expect(timer.times).toEqual([10.25])
})
