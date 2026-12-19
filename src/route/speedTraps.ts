// Speed Traps: in a braking zone the trainer slows a rider who is over the target, and a corner taken too fast costs time.
import { sim } from '../game/challengeSim'
import type { SpeedTrap } from '../race/routes'
import type { RouteState } from './routeSim'
import { routeTuning as t } from './routeTuning'
import { routeSlope } from './slope'

export type TrapResult = {
  index: number
  cleared: boolean
  penaltySeconds: number
  speedKmh: number
  /** Riding seconds when judged. */ at: number
}

export type TrapState = {
  /** The next trap to judge. */
  next: number
  /** Riding seconds when the brake began, or null when it is off. */
  brakingSince: number | null
  results: TrapResult[]
}

export const startTraps = (): TrapState => ({ next: 0, brakingSince: null, results: [] })

/** Seconds added for taking a corner `overKmh` over the target. */
export const trapPenalty = (overKmh: number): number =>
  overKmh <= t.toleranceKmh ? 0 : Math.min(t.penaltyMax, t.penaltyBase + t.penaltyPerKmh * overKmh)

export const penaltySeconds = (s: RouteState): number =>
  s.traps.results.reduce((sum, r) => sum + r.penaltySeconds, 0)

const upcoming = (s: RouteState): SpeedTrap | undefined => s.layout.traps[s.traps.next]

const braking = (s: RouteState): boolean => {
  const trap = upcoming(s)
  return (
    trap !== undefined &&
    s.traps.brakingSince !== null &&
    s.meters >= trap.brakeMeters &&
    s.meters < trap.cornerMeters
  )
}

const brakeLevel = (s: RouteState): number =>
  s.traps.brakingSince === null
    ? 0
    : Math.min(1, Math.max(0, (s.seconds - s.traps.brakingSince) / t.brakeRampSeconds))

/** Extra slowing in m/s² while braking. Coasting brakes fully, pushing on at half FTP cancels it, and a descent's pull is cancelled. */
export function brakeDeceleration(s: RouteState, slope: number): number {
  if (!braking(s)) return 0
  const easedOff = Math.max(0, 1 - s.power / (t.brakeFreeFtp * s.ftp))
  return brakeLevel(s) * (t.brakeDecel + t.gravity * Math.max(0, -slope)) * easedOff
}

/** After a move: clears a trap once the rider is at the target in its zone, or judges it at the corner. Each is judged once. */
export function judgeTraps(s: RouteState): RouteState {
  let { next, brakingSince, results } = s.traps
  const kmh = s.speed * 3.6
  while (next < s.layout.traps.length) {
    const trap = s.layout.traps[next]!
    if (s.meters < trap.brakeMeters) break
    if (kmh <= trap.targetKmh || s.meters >= trap.cornerMeters) {
      const penalty = trapPenalty(kmh - trap.targetKmh)
      results = [
        ...results,
        {
          index: next,
          cleared: penalty === 0,
          penaltySeconds: penalty,
          speedKmh: kmh,
          at: s.seconds,
        },
      ]
      next++
      brakingSince = null
      continue
    }
    brakingSince ??= s.seconds
    break
  }
  return next === s.traps.next && brakingSince === s.traps.brakingSince
    ? s
    : { ...s, traps: { next, brakingSince, results } }
}

/** What the trainer should do: simulate this slope, or brake at this level. */
export function trainerLoad(
  s: RouteState,
): { mode: 'slope'; slope: number } | { mode: 'brake'; level: number } {
  if (braking(s)) return { mode: 'brake', level: brakeLevel(s) }
  return {
    mode: 'slope',
    slope: Math.min(sim.maxSlope, Math.max(-sim.maxSlope, routeSlope(s.layout, s.meters))),
  }
}

const warnMeters = (s: RouteState): number => Math.max(t.warnMinMeters, t.warnSeconds * s.speed)

export function trapView(s: RouteState): {
  state: 'none' | 'warn' | 'braking' | 'cleared' | 'busted'
  targetKmh: number
  metersToCorner: number
  penaltySeconds: number
} {
  const next = upcoming(s)
  const last = s.traps.results.at(-1)
  const lastTrap = last && s.layout.traps[last.index]
  const show = (
    state: 'warn' | 'braking' | 'cleared' | 'busted',
    trap: SpeedTrap,
    penalty = 0,
  ) => ({
    state,
    targetKmh: trap.targetKmh,
    metersToCorner: Math.max(0, trap.cornerMeters - s.meters),
    penaltySeconds: penalty,
  })
  if (next && braking(s)) return show('braking', next)
  if (
    last &&
    lastTrap &&
    (s.meters < lastTrap.exitMeters || s.seconds - last.at < t.resultSeconds)
  ) {
    return show(last.cleared ? 'cleared' : 'busted', lastTrap, last.penaltySeconds)
  }
  if (next && s.meters >= next.brakeMeters - warnMeters(s)) return show('warn', next)
  return {
    state: 'none',
    targetKmh: next?.targetKmh ?? 0,
    metersToCorner: next ? Math.max(0, next.cornerMeters - s.meters) : 0,
    penaltySeconds: 0,
  }
}

/** True from the warning until the corner ends, so the demo clock can drop to ×1. */
export function nearTrap(s: RouteState): boolean {
  const last = s.traps.results.at(-1)
  const lastTrap = last && s.layout.traps[last.index]
  if (lastTrap && s.meters < lastTrap.exitMeters) return true
  const next = upcoming(s)
  return (
    next !== undefined && s.meters >= next.brakeMeters - warnMeters(s) && s.meters < next.exitMeters
  )
}
