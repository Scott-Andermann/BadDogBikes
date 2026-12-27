// What a Race takes from a Route: real slopes, real mass and its Speed Traps (ADR 0007), for the rider and the NPCs alike.
import { travelScale, type RouteLayout } from '../race/routes'
import { acceleration, routeSlope, routeTuning } from '../route/routeSim'
import { speedAt } from './physics'
import { tactics, type View } from './tactics'

/** Every racer weighs the same and shares the rider's FTP, so equal effort always means equal speed. */
export type RaceRoad = {
  layout: RouteLayout
  laps: number
  ftp: number
  riderKg: number
  /** Meters on the flat tracks that take as long as one meter here. Tactics are tuned in those. */
  stretch: number
  /** Seconds at race pace from the start of a lap to the end of each of its steps. */
  marks: number[]
  /** The rider is on a trainer, which brakes for Speed Traps for real. */
  trainer?: boolean
  /** The trainer's brake waits until the rider eases off. */
  easeOff?: boolean
}

const top = routeTuning.maxKmh / 3.6

/** Acceleration at an effort, with `drag` as the share of air drag left. */
export const pull = (
  road: RaceRoad,
  speed: number,
  effort: number,
  slope: number,
  drag: number,
): number => acceleration({ speed, power: effort * road.ftp, riderKg: road.riderKg }, slope, drag)

/** The speed an effort settles at on this slope, by bisection: more speed always means less acceleration. */
export function steadySpeed(road: RaceRoad, effort: number, slope: number, drag = 1): number {
  let low = 0,
    high = top
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2
    if (pull(road, mid, effort, slope, drag) > 0) low = mid
    else high = mid
  }
  return (low + high) / 2
}

/** The effort that gives `gain` m/s² at this speed. */
export function effortToGain(
  road: RaceRoad,
  speed: number,
  gain: number,
  slope: number,
  drag: number,
): number {
  const mass = road.riderKg + routeTuning.bikeKg
  const coasting = pull(road, speed, 0, slope, drag)
  const watts =
    ((gain - coasting) * mass * Math.max(speed, routeTuning.minPowerSpeed)) / routeTuning.efficiency
  return Math.max(0, watts / road.ftp)
}

type Lap = Pick<RaceRoad, 'layout' | 'ftp' | 'riderKg'>

/** A lap at race pace, step by step, with each corner's cost where it falls. */
function lapMarks(road: Lap): number[] {
  const { slopes, lengthMeters, traps } = road.layout
  const step = lengthMeters / slopes.length
  const flat = { ...road, laps: 1, stretch: 1, marks: [] }
  const seconds = slopes.map(
    (slope) => step / (steadySpeed(flat, tactics.racePace, slope) * travelScale(road.layout)),
  )
  for (const trap of traps) {
    const at = Math.floor((trap.cornerMeters % lengthMeters) / step)
    seconds[Math.min(at, seconds.length - 1)]! += cornerSeconds
  }
  let total = 0
  return seconds.map((s) => (total += s))
}

/** Seconds for a lap at race pace, with the time corners cost. */
export const lapSeconds = (road: Lap): number => lapMarks(road).at(-1)!

/** Seconds at race pace to cover `meters` from the start, over the hills and corners on the way. */
export function paceSeconds({ layout, marks }: RaceRoad, meters: number): number {
  if (meters <= 0) return 0
  const laps = Math.floor(meters / layout.lengthMeters)
  const at = ((meters - laps * layout.lengthMeters) / layout.lengthMeters) * marks.length
  const i = Math.floor(at)
  const before = i > 0 ? marks[i - 1]! : 0
  const within = i < marks.length ? (marks[i]! - before) * (at - i) : 0
  return laps * marks.at(-1)! + before + within
}
/** What slowing for a Speed Trap and getting going again costs, about. */
const cornerSeconds = 6

export function raceRoad(
  layout: RouteLayout,
  laps: number,
  rider: { ftp: number; riderKg: number },
): RaceRoad {
  const marks = lapMarks({ layout, ...rider })
  const pace = layout.lengthMeters / marks.at(-1)!
  return { layout, laps, ...rider, stretch: speedAt(tactics.racePace) / pace, marks }
}

/** What turns a speed at `meters` into the one the same riding would hold on a flat track. */
export const flatPace = (road: RaceRoad, meters: number): number =>
  speedAt(tactics.racePace) / steadySpeed(road, tactics.racePace, routeSlope(road.layout, meters))

/** What an NPC sees, as if it were on a flat track, so the same tactics fit short and hilly roads. */
export function flatView(road: RaceRoad, v: View): View {
  const k = flatPace(road, v.meters)
  return {
    ...v,
    meters: v.meters * road.stretch,
    left: v.left * road.stretch,
    raceMeters: v.raceMeters * road.stretch,
    speed: v.speed * k,
    speedAhead: v.speedAhead * k,
    target: v.target && { ...v.target, speed: v.target.speed * k },
  }
}

/** Seconds an NPC brakes late into its next corner: usually none. A bold one gets it wrong more often. */
export const lateBrake = (aggression: number, random: () => number): number =>
  random() < 0.03 + aggression * 0.12 ? 1.8 + random() * 1.4 : 0
