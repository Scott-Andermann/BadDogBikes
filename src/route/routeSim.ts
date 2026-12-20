// Route Ride physics: the TypeScript simulation owns speed, distance and time; Unity draws the distance it is sent.
import { maxLaps, type RouteLayout } from '../race/routes'
import { routeTuning as t } from './routeTuning'
import { routeSlope } from './slope'
import { brakedSpeed, judgeTraps, penaltySeconds, startTraps, type TrapState } from './speedTraps'

export { routeTuning } from './routeTuning'
export { routeSlope }

export type RouteState = {
  layout: RouteLayout
  ftp: number
  riderKg: number
  /** How many times round; 1 unless the Route is a loop. */
  laps: number
  /** Distance since the start, over every lap. */
  meters: number
  /** Meters per second. */
  speed: number
  /** Riding time. Penalties are added by `finishSeconds`. */
  seconds: number
  power: number
  cadence: number
  /** Simulated rider's freshness, 0–1. */
  legs: number
  finished: boolean
  traps: TrapState
}

export const startRoute = (
  layout: RouteLayout,
  rider: { ftp: number; riderKg: number },
  laps = 1,
): RouteState => ({
  layout,
  ftp: rider.ftp,
  riderKg: rider.riderKg,
  laps: Math.max(1, Math.min(maxLaps(layout), Math.round(laps) || 1)),
  meters: 0,
  speed: 0,
  seconds: 0,
  power: 0,
  cadence: t.idleCadence,
  legs: 1,
  finished: false,
  traps: startTraps(),
})

export const rideMeters = (s: Pick<RouteState, 'layout' | 'laps'>): number =>
  s.layout.lengthMeters * s.laps

/** The lap being ridden, from 1. */
export const currentLap = (s: RouteState): number =>
  Math.min(s.laps, Math.floor(s.meters / s.layout.lengthMeters) + 1)

/** Riding time plus the time penalties from Speed Traps. */
export const finishSeconds = (s: RouteState): number => s.seconds + penaltySeconds(s)

/**
 * Acceleration in m/s² from the wheel power, gravity, rolling and air. `slope` is the sine of the road's angle, and
 * `drag` the share of air drag left in a draft.
 */
export function acceleration(
  s: Pick<RouteState, 'speed' | 'power' | 'riderKg'>,
  slope: number,
  drag = 1,
): number {
  const mass = s.riderKg + t.bikeKg
  const drive = (s.power * t.efficiency) / Math.max(s.speed, t.minPowerSpeed)
  const gravity = mass * t.gravity * slope
  const rolling = t.rollingResistance * mass * t.gravity * Math.sqrt(1 - slope * slope)
  const air = drag * 0.5 * t.airDensity * t.dragArea * s.speed * s.speed
  return Math.min(t.maxAcceleration, (drive - gravity - rolling - air) / mass)
}

function slice(s: RouteState, h: number, input: { pedaling: boolean; push: boolean }): RouteState {
  const effort = input.push ? Math.min(1, s.legs / t.pushFullLegs) : 0
  const goal =
    input.pedaling || input.push ? s.ftp * (t.pedalFtp + (t.pushFtp - t.pedalFtp) * effort) : 0
  const cadenceGoal = input.push ? t.pushCadence : input.pedaling ? t.pedalCadence : t.idleCadence
  const k = Math.min(1, h / t.responseSeconds)
  const power = s.power + (goal - s.power) * k
  const cadence = s.cadence + (cadenceGoal - s.cadence) * k
  const legs = Math.min(
    1,
    Math.max(0, s.legs + h * ((1 - effort) / t.pushRecovery - effort / t.pushSeconds)),
  )

  const slope = routeSlope(s.layout, s.meters)
  const pushed = { ...s, power }
  const free = Math.max(0, s.speed + acceleration(pushed, slope) * h)
  const speed = Math.min(t.maxKmh / 3.6, brakedSpeed(pushed, free, slope, h))
  const length = rideMeters(s)
  const reach = s.meters + speed * h
  if (reach < length)
    return judgeTraps({ ...s, power, cadence, legs, speed, meters: reach, seconds: s.seconds + h })
  const used = speed > 0 ? (length - s.meters) / speed : 0
  return judgeTraps({
    ...s,
    power,
    cadence,
    legs,
    speed,
    meters: length,
    seconds: s.seconds + used,
    finished: true,
  })
}

/** Rides `dt` seconds in slices of at most 0.1 s, so the step size never changes the result. */
export function stepRoute(
  s: RouteState,
  dt: number,
  input: { pedaling: boolean; push: boolean },
): RouteState {
  if (s.finished || dt <= 0) return s
  const slices = Math.ceil(dt / t.maxSliceSeconds - 1e-9)
  for (let i = 0; i < slices && !s.finished; i++) s = slice(s, dt / slices, input)
  return s
}
