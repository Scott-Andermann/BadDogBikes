import { routes } from '../race/routes'
import { frontGrid } from './frontGrid.testutil'
import {
  createRace,
  createRouteRace,
  dogOf,
  raceOver,
  settleRace,
  standings,
  stepRace,
  type RaceState,
} from './raceSim'

const crit = routes.find((r) => r.id === 'route-crit')!
const rider = { ftp: 200, riderKg: 75 }

/** Rides to the line at a steady effort, stopping only to brake and to repair the bike. */
function finish(race: RaceState): RaceState {
  while (!raceOver(race) && race.t < 3600) {
    const { traps } = dogOf(race)
    const easing = !!traps.spill || traps.brakingSince !== null
    race = stepRace(race, 0.1, easing ? 0 : 0.95, easing ? 0 : 90)
  }
  return settleRace(race)
}

describe('field size', () => {
  it.each([
    ['a Region track', (size: number) => createRace(5000, 3, {}, size)],
    [
      'a Route with Speed Traps',
      (size: number) => createRouteRace(crit, 1, rider, 3, false, {}, size),
    ],
  ])('gives every rider an identity and a finish on %s, with 4 or 10 riders', (_, create) => {
    for (const size of [4, 10]) {
      const race = create(size)
      expect(race.racers).toHaveLength(size)
      expect(dogOf(race).id).toBe('dog')
      expect(new Set(race.racers.map((x) => x.id)).size).toBe(size)
      expect(new Set(race.racers.map((x) => x.name)).size).toBe(size)
      // Nobody shares a place on the grid.
      expect(new Set(race.racers.map((x) => `${x.meters},${x.lateral ?? 0}`)).size).toBe(size)

      const order = standings(finish(race))
      expect(new Set(order.map((x) => x.id)).size).toBe(size)
      const times = order.map((x) => x.finishedAt)
      expect(times).not.toContain(null)
      expect(times).toEqual([...times].sort((a, b) => a! - b!))
    }
  })

  it('pins the line-up and finish times of a four-rider Race', () => {
    expect(createRace(5000, 1).racers.map((x) => x.name)).toEqual([
      'You',
      'Biscuit',
      'Nova',
      'Sparky',
    ])
    expect(createRace(5000, 7).racers.map((x) => x.name)).toEqual([
      'You',
      'Rocket',
      'Biscuit',
      'Moxie',
    ])
    expect(
      standings(finish(frontGrid(createRace(5000, 7)))).map((x) => x.finishedAt!.toFixed(2)),
    ).toEqual(['335.08', '335.29', '351.58', '358.62'])
  })

  it('starts the rider in every grid slot about equally often', () => {
    const counts = new Map<string, number>()
    for (let seed = 1; seed <= 400; seed++) {
      const { meters, lateral } = dogOf(createRace(5000, seed, {}, 4, 12))
      const slot = `${meters + 0},${lateral}`
      counts.set(slot, (counts.get(slot) ?? 0) + 1)
    }
    expect(counts.size).toBe(4)
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(60)
      expect(count).toBeLessThan(140)
    }
  })

  it('keeps the random slot on a narrow single-file grid', () => {
    const narrow = { ...crit, widthSections: [{ fromMeters: 0, toMeters: 100, widthMeters: 4 }] }
    const places = new Set<number>()
    for (let seed = 1; seed <= 200; seed++) {
      const race = createRouteRace(narrow, 1, rider, seed, false, {}, 10)
      places.add(dogOf(race).meters + 0)
      expect(new Set(race.racers.map((x) => x.meters)).size).toBe(10)
    }
    expect(places.size).toBe(10)
  })

  it('lines ten riders up differently from one seed to the next', () => {
    const lineup = (seed: number) =>
      createRace(5000, seed, {}, 10)
        .racers.map((x) => x.id)
        .join()
    expect(lineup(1)).toBe(lineup(1))
    expect(lineup(1)).not.toBe(lineup(2))
  })
})
