// Route Ride physics: the TypeScript simulation owns speed, distance and time; Unity draws the distance it is sent.
import { maxLaps, travelScale, type RouteLayout } from '../race/routes'
import { routeTuning as t } from './routeTuning'
import { routeSlope } from './slope'
import { brakedSpeed, judgeTraps, startTraps, tumble, type TrapState } from './speedTraps'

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
  seconds: number
  power: number
  trainer?: boolean
  /** The trainer's brake waits until the rider eases off. */
  easeOff?: boolean
  cadence: number
  /** Simulated rider's freshness, 0–1. */
  legs: number
  finished: boolean
  traps: TrapState
  /** A Time Trial: the meters ridden before the line. Its laps then count the run-up as one more. */
  runUp?: number
}

export const startRoute = (
  layout: RouteLayout,
  rider: { ftp: number; riderKg: number },
  laps = 1,
  { seed, easeOff, runUp }: { seed?: number; easeOff?: boolean; runUp?: number } = {},
): RouteState => {
  const chosen = Math.max(1, Math.min(maxLaps(layout), Math.round(laps) || 1))
  const trial = !!layout.loop && runUp !== undefined
  const meters = trial ? layout.lengthMeters - runUp : 0
  const traps = startTraps(seed)
  return {
    layout,
    ftp: rider.ftp,
    riderKg: rider.riderKg,
    laps: trial ? chosen + 1 : chosen,
    meters,
    speed: 0,
    seconds: 0,
    power: 0,
    cadence: t.idleCadence,
    legs: 1,
    finished: false,
    // Corners behind the start are never ridden.
    traps: { ...traps, next: layout.traps.filter((x) => x.cornerMeters < meters).length },
    ...(trial && { runUp }),
    ...(easeOff && { easeOff }),
  }
}

/** Where the Ride began. */
export const startMeters = (s: Pick<RouteState, 'layout' | 'runUp'>): number =>
  s.runUp === undefined ? 0 : s.layout.lengthMeters - s.runUp

export const rideMeters = (s: Pick<RouteState, 'layout' | 'laps'>): number =>
  s.layout.lengthMeters * s.laps

/** The lap being ridden, from 1. */
export const currentLap = (s: RouteState): number =>
  Math.min(s.laps, Math.floor(s.meters / s.layout.lengthMeters) + 1)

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

type RouteInput = { pedaling: boolean; push: boolean } | { power: number; cadence: number }

function riderInput(s: RouteState, h: number, input: RouteInput) {
  if ('power' in input)
    return { power: input.power, cadence: input.cadence, legs: s.legs, trainer: true }

  const effort = input.push ? Math.min(1, s.legs / t.pushFullLegs) : 0
  const goal =
    input.pedaling || input.push ? s.ftp * (t.pedalFtp + (t.pushFtp - t.pedalFtp) * effort) : 0
  const cadenceGoal = input.push ? t.pushCadence : input.pedaling ? t.pedalCadence : t.idleCadence
  const k = Math.min(1, h / t.responseSeconds)
  return {
    power: s.power + (goal - s.power) * k,
    cadence: s.cadence + (cadenceGoal - s.cadence) * k,
    legs: Math.min(
      1,
      Math.max(0, s.legs + h * ((1 - effort) / t.pushRecovery - effort / t.pushSeconds)),
    ),
    trainer: false,
  }
}

function slice(s: RouteState, h: number, input: RouteInput): RouteState {
  const pushed = { ...s, ...riderInput(s, h, input) }
  const slope = routeSlope(s.layout, s.meters)
  const free = Math.max(0, s.speed + acceleration(pushed, slope) * h)
  const fall = tumble(pushed, h)
  const speed = fall?.speed ?? Math.min(t.maxKmh / 3.6, brakedSpeed(pushed, free, slope, h))
  const traps = fall?.traps ?? s.traps
  const length = rideMeters(s)
  const along = speed * travelScale(s.layout)
  const reach = s.meters + along * h
  if (reach < length)
    return judgeTraps({
      ...pushed,
      speed,
      traps,
      meters: reach,
      seconds: s.seconds + h,
    })
  const used = along > 0 ? (length - s.meters) / along : 0
  return judgeTraps({
    ...pushed,
    speed,
    traps,
    meters: length,
    seconds: s.seconds + used,
    finished: true,
  })
}

/** Rides `dt` seconds in slices of at most 0.1 s, so the step size never changes the result. */
export function stepRoute(s: RouteState, dt: number, input: RouteInput): RouteState {
  if (s.finished || dt <= 0) return s
  const slices = Math.ceil(dt / t.maxSliceSeconds - 1e-9)
  for (let i = 0; i < slices && !s.finished; i++) s = slice(s, dt / slices, input)
  return s
}
