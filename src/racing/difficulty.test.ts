import { routes } from '../race/routes'
import { clampDifficulty, lengthBoost, npcStrength } from './difficulty'
import { createRace, createRouteRace, type RaceState } from './raceSim'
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
    const race = createRace(1e5, 3, {}, 4, 10, 45)
    for (const strength of strengths(race)) expect(strength).toBeCloseTo(1.15)
    expect(race.difficulty).toBe(10)
    expect(createRace(1e5, 3, {}, 4, 99, 45).difficulty).toBe(10)
    for (const strength of strengths(createRace(1e5, 3, {}, 4, NaN, 45)))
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
