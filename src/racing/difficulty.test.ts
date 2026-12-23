import { routes } from '../race/routes'
import { clampDifficulty, lengthBoost, npcStrength, payLevel } from './difficulty'
import {
  createRace,
  createRouteRace,
  dogOf,
  setDifficulty,
  stepRace,
  type RaceState,
} from './raceSim'
import { field } from './tactics'

const named = Object.values(field).flat()
/** Each NPC's FTP against its named rival's. */
const strengths = (race: RaceState) =>
  race.racers.slice(1).map((x) => x.profile!.ftp / named.find((p) => p.id === x.id)!.ftp)

describe('how strong the NPCs are', () => {
  it('moves 2.5% for each level either side of 4', () => {
    expect(npcStrength(4, 45)).toBe(1)
    expect(npcStrength(1, 45)).toBeCloseTo(0.925)
    expect(npcStrength(10, 45)).toBeCloseTo(1.15)
  })

  it('adds up to 10% for a short Race and nothing from 45 minutes', () => {
    for (const [minutes, boost] of [
      [0, 0.1],
      [3, 0.1],
      [8, 0.1],
      [14, 0.075],
      [20, 0.05],
      [45, 0],
      [600, 0],
    ] as const)
      expect(lengthBoost(minutes)).toBeCloseTo(boost)
  })

  it('turns anything that is not a level into one', () => {
    expect([0, 11, 4.4, 7].map(clampDifficulty)).toEqual([1, 10, 4, 7])
    expect(['7', undefined, null, NaN, Infinity].map(clampDifficulty)).toEqual([4, 4, 4, 4, 4])
  })

  it('scales every NPC in a Race, and records the level it used', () => {
    const race = createRace(1e5, 3, {}, 4, 0, undefined, { difficulty: 10, minutes: 45 })
    for (const strength of strengths(race)) expect(strength).toBeCloseTo(1.15)
    expect(race.difficulty).toBe(10)
    expect(
      createRace(1e5, 3, {}, 4, 0, undefined, { difficulty: 99, minutes: 45 }).difficulty,
    ).toBe(10)
    for (const strength of strengths(
      createRace(1e5, 3, {}, 4, 0, undefined, { difficulty: NaN, minutes: 45 }),
    ))
      expect(strength).toBeCloseTo(1)
  })

  it('takes a Route Race’s length from the Route, not from a flat road of the same distance', () => {
    const climb = routes.find((r) => r.id === 'route-caldera')!
    const flat = { ...climb, traps: [], slopes: climb.slopes.map(() => 0) }
    const of = (layout: typeof climb) =>
      strengths(createRouteRace(layout, 2, { ftp: 250, riderKg: 75 }, 3))[0]!
    // Two climbing laps take far longer than the same distance on the flat.
    expect(of(climb)).toBeLessThan(of(flat) - 0.01)
  })
})

/** Seconds raced at each level, by level. */
const raced = (at: Record<number, number>) => Array.from({ length: 11 }, (_, i) => at[i] ?? 0)

describe('the level that sets the Rep', () => {
  it('is the lowest with more than 30 seconds at or below it, however they are split up', () => {
    expect(payLevel(raced({ 1: 20, 2: 20, 8: 600 }), 8)).toBe(2)
    expect(payLevel(raced({ 3: 31, 8: 600 }), 8)).toBe(3)
    expect(payLevel(raced({ 1: 30, 8: 600 }), 8)).toBe(8)
  })

  it('is the lowest raced when the whole Race is shorter than that', () => {
    expect(payLevel(raced({ 7: 10, 6: 5 }), 7)).toBe(6)
    expect(payLevel(raced({}), 7)).toBe(7)
  })
})

describe('changing the level during a Race', () => {
  const ftps = (race: RaceState) => race.racers.slice(1).map((x) => x.profile!.ftp)

  it('makes the NPCs stronger or weaker at once, and undoes exactly', () => {
    const start = createRace(1e5, 3, {}, 4, 0, undefined, { difficulty: 4, minutes: 45 })
    const harder = setDifficulty(start, 10)
    ftps(harder).forEach((ftp, i) => expect(ftp / ftps(start)[i]!).toBeCloseTo(1.15))
    expect(harder.difficulty).toBe(10)
    ftps(setDifficulty(harder, 4)).forEach((ftp, i) => expect(ftp).toBeCloseTo(ftps(start)[i]!))
    expect(setDifficulty(start, 99).difficulty).toBe(10)
    expect(setDifficulty(start, NaN)).toBe(start)
  })

  it('counts racing seconds at each level, and none after the rider finishes', () => {
    let race = createRace(2000, 3)
    for (let i = 0; i < 20; i++) race = stepRace(race, 0.1, 1)
    race = setDifficulty(race, 2)
    for (let i = 0; i < 3000; i++) race = stepRace(race, 0.1, 1)
    expect(dogOf(race).finishedAt).not.toBeNull()
    expect(race.levelSeconds[4]).toBeCloseTo(2)
    expect(race.levelSeconds[2]!).toBeCloseTo(dogOf(race).finishedAt! - 2, 0)
  })

  it('locks for the last minute, and stays locked if the rider then slows', () => {
    const start = createRace(3000, 3)
    expect(setDifficulty(start, 9).difficulty).toBe(9)
    // 100 s in, 1500 m ridden leaves 100 s at that pace, and 2200 m leaves 36 s.
    const at = (meters: number) =>
      stepRace(
        {
          ...start,
          t: 100,
          racers: start.racers.map((x, i) => (i ? x : { ...x, meters, speed: 14 })),
        },
        0.1,
        1,
      )
    expect(setDifficulty(at(1500), 9).difficulty).toBe(9)
    const late = at(2200)
    expect(setDifficulty(late, 9)).toBe(late)
    const slowed = stepRace({ ...late, t: 1000 }, 0.1, 0)
    expect(setDifficulty(slowed, 9)).toBe(slowed)
  })

  it('refuses a change once the rider has finished', () => {
    const start = createRace(1e5, 3)
    const done = {
      ...start,
      racers: start.racers.map((x, i) => (i ? x : { ...x, finishedAt: 500 })),
    }
    expect(setDifficulty(done, 9)).toBe(done)
  })
})

describe('the last-minute lock on a Route', () => {
  const caldera = routes.find((r) => r.id === 'route-caldera')!
  const steps = caldera.slopes.length

  /** Seconds still to ride when the level locked, for a rider holding steady watts. */
  function lockedWith(slopes: number[]): number {
    const layout = { ...caldera, traps: [], slopes }
    let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 3)
    race = { ...race, racers: [dogOf(race)] }
    let lockedAt: number | undefined
    while (dogOf(race).finishedAt === null && race.t < 7200) {
      race = stepRace(race, 0.1, 0.95)
      if (race.levelLocked) lockedAt ??= race.t
    }
    return dogOf(race).finishedAt! - lockedAt!
  }

  it('comes about a minute out, whether the road ends uphill or down', () => {
    const halves = (first: number, last: number) =>
      Array.from({ length: steps }, (_, i) => (i < steps / 2 ? first : last))
    for (const slopes of [halves(0, 0.09), halves(0.09, -0.02), halves(0, 0)]) {
      expect(lockedWith(slopes)).toBeGreaterThan(50)
      expect(lockedWith(slopes)).toBeLessThan(75)
    }
  })
})
