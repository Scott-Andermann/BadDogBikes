import { routes } from '../race/routes'
import { wallUp } from '../route/speedTraps'
import { createRace, createRouteRace, dogOf, raceOver, stepRace, trapRider } from './raceSim'
import {
  darkness,
  endWarmup,
  startOf,
  stepStart,
  warmupDuration,
  warmupFor,
  type RaceStart,
} from './raceStart'

/** Steps until the phase changes, and says how long that took. */
function ride(s: RaceStart): { s: RaceStart; seconds: number } {
  const { phase } = s
  let steps = 0
  while (s.phase === phase) {
    s = stepStart(s, 0.1)
    steps++
  }
  return { s, seconds: steps / 10 }
}

it('warms up for the chosen time, fades, then counts down ten seconds', () => {
  const warmed = ride(startOf(180))
  expect(warmed).toMatchObject({ seconds: 180, s: { phase: 'fade' } })
  const faded = ride(warmed.s)
  expect(faded).toMatchObject({ seconds: 1, s: { phase: 'countdown', left: 10 } })
  const counted = ride(faded.s)
  expect(counted).toMatchObject({ seconds: 10, s: { phase: 'race' } })
  expect(counted.s.warmedSeconds).toBeCloseTo(180)
})

it('accepts exact seconds, caps long warm-ups, and rejects invalid times', () => {
  expect(warmupDuration('3:17')).toBe(197)
  expect(warmupDuration('0')).toBe(0)
  expect(warmupDuration('12')).toBe(600)
  expect(warmupDuration('3:70')).toBeNull()
})

it('goes straight to the countdown without a warm-up', () => {
  const start = startOf(0)
  expect(start).toMatchObject({ phase: 'countdown', left: 10, warmedSeconds: 0 })
  expect(darkness(start)).toBe(0)
})

it('credits only the warm-up that was ridden before it was skipped', () => {
  let s = startOf(300)
  for (let i = 0; i < 100; i++) s = stepStart(s, 0.1)
  s = ride(endWarmup(s)).s
  expect(s.phase).toBe('countdown')
  expect(s.warmedSeconds).toBeCloseTo(10)
})

it('is fully dark on both sides of the move to the start line, and clear well before the Race', () => {
  let before = endWarmup(startOf(60))
  while (stepStart(before, 0.1).phase === 'fade') before = stepStart(before, 0.1)
  expect(darkness(before)).toBeGreaterThan(0.85)
  const moved = stepStart(before, 0.1)
  expect(darkness(moved)).toBe(1)
  expect(darkness(stepStart(moved, 0.4))).toBe(1)
  expect(darkness(stepStart(moved, 3))).toBe(0)
})

it('lets a rider speed through a corner in the warm-up with no Spill and no brake', () => {
  const sizzle = routes.find((r) => r.id === 'route-sizzle')!
  let r = warmupFor(createRouteRace(sizzle, 1, { ftp: 250, riderKg: 75 }, 1, true))
  expect(r.racers).toHaveLength(1)
  for (let i = 0; i < 6000; i++) {
    r = stepRace(r, 0.1, 1)
    expect(wallUp(trapRider(r, dogOf(r))!)).toBe(false)
  }
  expect(dogOf(r).meters).toBeGreaterThan(sizzle.lengthMeters)
  expect(dogOf(r).traps.results).toEqual([])
  expect(raceOver(r)).toBe(false)
})

it('ends where a road that is not a loop ends', () => {
  const hill = routes.find((r) => !r.loop)!
  let r = warmupFor(createRouteRace(hill, 1, { ftp: 250, riderKg: 75 }, 1))
  for (let i = 0; i < 20_000 && !raceOver(r); i++) r = stepRace(r, 0.1, 1)
  expect(raceOver(r)).toBe(true)
})

it('warms up from 0 whatever grid slot the rider drew', () => {
  const race = createRace(5000, 1)
  const behind = { ...race, racers: race.racers.map((x) => ({ ...x, meters: -10.2 })) }
  expect(dogOf(warmupFor(behind)).meters).toBe(0)
})
