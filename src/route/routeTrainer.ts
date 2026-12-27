import { maxSlope, type TrainerLink } from '../core/trainer-link'
import { createTrainerRider } from '../racing/trainerRider'
import { routeSlope, stepRoute, type RouteState } from './routeSim'
import { wallUp } from './speedTraps'

export function createRouteTrainer(link: TrainerLink, ftp: number, nowMs: () => number) {
  const rider = createTrainerRider(link, ftp, nowMs)
  return {
    step(state: RouteState, dt: number) {
      const slope = routeSlope(state.layout, state.meters)
      rider.steer(false, slope, wallUp(state) ? maxSlope : 0, !!state.traps.spill)
      return stepRoute(state, dt, { power: rider.watts(), cadence: rider.cadence() })
    },
    silent: rider.silent,
    reading: rider.reading,
    stop: rider.stop,
  }
}
