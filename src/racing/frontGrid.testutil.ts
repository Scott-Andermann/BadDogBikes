import type { RaceState } from './raceSim'

/** Lines the riders up in array order, the rider in front, for tests that need a known grid. */
export function frontGrid(race: RaceState): RaceState {
  const slots = [...race.racers].sort(
    (a, b) => b.meters - a.meters || (b.lateral ?? 0) - (a.lateral ?? 0),
  )
  return {
    ...race,
    racers: race.racers.map((x, i) => ({
      ...x,
      meters: slots[i]!.meters,
      lateral: slots[i]!.lateral,
    })),
  }
}
