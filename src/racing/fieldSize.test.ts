import { routes } from '../race/routes'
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

  it('races four riders exactly as it did before larger fields', () => {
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
    expect(standings(finish(createRace(5000, 7))).map((x) => x.finishedAt!.toFixed(2))).toEqual([
      '348.09',
      '348.30',
      '348.53',
      '354.94',
    ])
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
