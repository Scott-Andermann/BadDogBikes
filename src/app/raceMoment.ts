// What a Race's recording keeps of one step, between the Race before it and after it.
import type { createRideRecorder } from '../core/ride-recorder'
import type { createRaceGaps } from '../racing/raceGaps'
import { dogOf, placeOf, type RaceState } from '../racing/raceSim'
import { routeElevation } from '../route/slope'

/** `gaps` has heard `after`. */
export function recordMoment(
  log: ReturnType<typeof createRideRecorder>,
  gaps: ReturnType<typeof createRaceGaps>,
  before: RaceState,
  after: RaceState,
): void {
  const me = dogOf(after)
  const place = placeOf(after, me.id)
  log.setContext({
    rideSeconds: after.t,
    courseMeters: me.meters,
    speedKmh: me.speed * 3.6,
    ...(after.road && { elevationMeters: routeElevation(after.road.layout, me.meters) }),
    // In standings order, like the places.
    gapSeconds: gaps.behind(after)[place - 1],
    place,
  })
  after.racers.forEach((x, i) => {
    if (x !== me && x.move.kind === 'attack' && before.racers[i]!.move.kind !== 'attack')
      log.mark('rivalAttack', x.name)
  })
  if (me.traps.spill && !dogOf(before).traps.spill) log.mark('spill')
}
