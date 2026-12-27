// Speed Traps: the speed at the corner's entry is what counts. On the way in, a rider over the target is slowed if they ease off.
import { maxSlope } from '../core/trainer-link'
import { travelScale, type SpeedTrap } from '../race/routes'
import type { RouteState } from './routeSim'
import { routeTuning as t } from './routeTuning'
import { routeSlope } from './slope'
import {
  cornerLuck,
  holdChance,
  isIssue,
  spillFor,
  stepSpill,
  type BikeIssue,
  type Spill,
  type SpillKind,
} from './spill'

export type TrapResult = {
  /** Counts on over the laps: the second lap of a Route with 3 traps starts at 3. */
  index: number
  cleared: boolean
  /** Cleared by luck, over the limit. */
  lucky?: true
  /** What it led to; null when cleared. */
  spill?: SpillKind | null
  /** Only on Rides saved before Spills, whose finish time includes it. */
  penaltySeconds?: number
  speedKmh: number
  /** Riding seconds when judged. */ at: number
}

export type TrapState = {
  /** The next trap to judge. */
  next: number
  /** Riding seconds when the brake for the next corner began, or null before that. */
  brakingSince: number | null
  /** With `easeOff`: riding seconds when the rider eased off for this corner, or null while they pedal on. */
  easedSince?: number | null
  /** Decides this rider's luck in corners taken too fast. Left out, they never have any. */
  seed?: number
  /** The rider has reached the target since then, so a trainer's brake has done its work for this corner. */
  slowed?: boolean
  /** The rider is sliding, down or fixing their bike right now. */
  spill?: Spill | null
  results: TrapResult[]
}

/** What the traps need to know about a rider, so NPCs in a Race face them too. */
export type TrapRider = Pick<
  RouteState,
  'layout' | 'laps' | 'meters' | 'speed' | 'seconds' | 'power' | 'ftp' | 'riderKg' | 'traps'
> & {
  /** On a trainer that brakes for real, so pedaling pushes against the brake instead of cancelling it. */
  trainer?: boolean
  /** The trainer's brake waits until the rider eases off, instead of coming on at the braking point by itself. */
  easeOff?: boolean
  cadence?: number
  /** Corner speed this rider is allowed, as a share of the posted one. */
  corner?: number
  /** The slope this rider's brake is worth; the steepest one a trainer is sent when left out. */
  brakeSlope?: number
}

/** Slowing at this rider's full brake, in m/s². */
const brakeDecel = (s: TrapRider): number =>
  t.brakeDecel - (t.brakeDecel - t.coastDecel) * (1 - (s.brakeSlope ?? maxSlope) / maxSlope)

export const startTraps = (seed?: number): TrapState => ({
  next: 0,
  brakingSince: null,
  results: [],
  ...(seed !== undefined && { seed }),
})

const idle = (s: TrapRider): boolean => s.power < t.coastFtp * s.ftp
/** The brake waits for this rider to ease off. On the pads it always has. */
const waits = (s: TrapRider): boolean => !!s.trainer && !!s.easeOff
const easing = (s: TrapRider): boolean => s.power < t.brakeFreeFtp * s.ftp
const pedalsStill = (s: TrapRider): boolean => idle(s) && (!s.trainer || (s.cadence ?? 0) === 0)

/** A step for a rider in a Spill, whose watts do nothing. Null when they are riding. */
export function tumble(s: TrapRider, seconds: number): { speed: number; traps: TrapState } | null {
  if (!s.traps.spill) return null
  const { speed, next } = stepSpill(s.traps.spill, pedalsStill(s), seconds)
  return { speed, traps: { ...s.traps, spill: next } }
}

/** Trap `index` at its distance since the start of the Ride, whichever lap it is on. */
function trapAt(s: TrapRider, index: number): SpeedTrap | undefined {
  const { traps, lengthMeters } = s.layout
  if (index >= traps.length * s.laps) return undefined
  const trap = traps[index % traps.length]!
  const before = Math.floor(index / traps.length) * lengthMeters
  return {
    ...trap,
    targetKmh: trap.targetKmh * (s.corner ?? 1),
    brakeMeters: trap.brakeMeters + before,
    cornerMeters: trap.cornerMeters + before,
    exitMeters: trap.exitMeters + before,
  }
}

export const upcoming = (s: TrapRider): SpeedTrap | undefined => trapAt(s, s.traps.next)

/** Where the corner just taken ends. */
export function lastCornerExit(s: TrapRider): number | undefined {
  const last = s.traps.results.at(-1)
  return last && trapAt(s, last.index)?.exitMeters
}

/**
 * Where a rider at this speed has to start slowing to reach the target at the corner. Two close corners can put it before
 * the painted zone, even in the corner before, which a trainer needs: it brakes far more gently than a bike.
 */
export function brakePoint(s: TrapRider, trap: SpeedTrap): number {
  const target = trap.targetKmh / 3.6
  // A descent keeps pulling until the brake is fully on.
  const pull = t.gravity * Math.max(0, -routeSlope(s.layout, s.meters))
  const top = s.speed + (pull * t.brakeRampSeconds) / 2
  const slowing = Math.max(0, top ** 2 - target ** 2) / (2 * brakeDecel(s))
  return trap.cornerMeters - (slowing + t.brakeReactSeconds * top) * travelScale(s.layout)
}

/** Over the target, beyond rounding. */
const tooFast = (s: TrapRider, trap: SpeedTrap): boolean => s.speed * 3.6 > trap.targetKmh + 0.05

const needsBrake = (s: TrapRider, trap: SpeedTrap): boolean =>
  tooFast(s, trap) && s.meters >= brakePoint(s, trap)

/** Keep enough room to finish a merge before entering the braking approach. */
export function speedBeforeBraking(
  s: TrapRider,
  trap: SpeedTrap,
  speed: number,
  dt: number,
): number {
  const entering = (v: number) =>
    needsBrake({ ...s, speed: v, meters: s.meters + v * travelScale(s.layout) * dt }, trap)
  if (!entering(speed)) return speed
  let low = trap.targetKmh / 3.6
  let high = speed
  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2
    if (entering(mid)) high = mid
    else low = mid
  }
  return low
}

/** Fast enough for a Spill. Cues use this, so they don't flicker while a rider pedals to hold the target. */
const wouldBust = (s: TrapRider, trap: SpeedTrap): boolean =>
  s.speed * 3.6 > trap.targetKmh + t.toleranceKmh

const braking = (s: TrapRider): boolean => {
  const trap = upcoming(s)
  return !!trap && s.traps.brakingSince !== null && tooFast(s, trap)
}

const brakeLevel = (s: TrapRider): number => {
  const { brakingSince, easedSince, slowed } = s.traps
  const since = waits(s) && !slowed ? (easedSince ?? null) : brakingSince
  return since === null ? 0 : Math.min(1, Math.max(0, (s.seconds - since) / t.brakeRampSeconds))
}

/**
 * The speed (m/s) the brake leaves of `free`, the speed without it. Coasting brakes fully. On the pads, pushing on at half
 * FTP cancels it; a trainer's wheel slows either way, only less for the watts put in, and so does the Dog. A descent's pull
 * is cancelled too. It slows the rider to the target and holds them there, never below.
 */
export function brakedSpeed(s: TrapRider, free: number, slope: number, seconds: number): number {
  const trap = upcoming(s)
  const target = trap ? trap.targetKmh / 3.6 : 0
  if (!trap || s.traps.brakingSince === null || free <= target) return free
  const wall = s.trainer && !s.traps.slowed
  const easedOff = wall ? 1 : Math.max(0, 1 - s.power / (t.brakeFreeFtp * s.ftp))
  const push = wall
    ? (s.power * t.efficiency) / (Math.max(s.speed, t.minPowerSpeed) * (s.riderKg + t.bikeKg))
    : 0
  const natural = (s.speed - free) / seconds
  // Like the trainer's, the brake replaces the road: it doesn't add to a climb that already slows the rider more.
  const brake = Math.max(0, brakeDecel(s) - push - natural) * brakeLevel(s) * easedOff
  return Math.max(target, free - brake * seconds)
}

/** After a move: judges each corner the rider has entered, once, and sets the brake for the next one. */
export function judgeTraps<S extends TrapRider>(s: S): S {
  let { next, brakingSince, easedSince, slowed, results, spill } = s.traps
  const kmh = s.speed * 3.6
  for (let trap = trapAt(s, next); trap; trap = trapAt(s, next)) {
    if (s.meters >= trap.cornerMeters) {
      const risk = spillFor(next, kmh, trap.targetKmh)
      const lucky =
        risk !== null &&
        s.traps.seed !== undefined &&
        cornerLuck(s.traps.seed, next) < holdChance(kmh - trap.targetKmh)
      const fresh = lucky ? null : risk
      // One Spill at a time: sliding through the next corner doesn't start another.
      if (fresh) spill ??= fresh
      results = [
        ...results,
        {
          index: next,
          cleared: fresh === null,
          ...(lucky && { lucky }),
          spill: fresh && spill ? spill.kind : null,
          speedKmh: kmh,
          at: s.seconds,
        },
      ]
      next++
      brakingSince = null
      easedSince = null
      slowed = false
      continue
    }
    if (spill) break
    if (needsBrake(s, trap)) brakingSince ??= s.seconds
    if (brakingSince !== null && !tooFast(s, trap)) slowed = true
    if (brakingSince !== null && waits(s)) {
      if (easing(s)) easedSince ??= s.seconds
      else if (s.power >= t.brakeLetGoFtp * s.ftp) easedSince = null
    }
    break
  }
  return next === s.traps.next &&
    brakingSince === s.traps.brakingSince &&
    easedSince === s.traps.easedSince &&
    slowed === s.traps.slowed
    ? s
    : { ...s, traps: { ...s.traps, next, brakingSince, easedSince, slowed, results, spill } }
}

/**
 * Whether a trainer should simulate the rider's brake now, to slow the wheel along with the Dog. Sent a little before the
 * braking point and dropped before the target is reached, because a trainer takes seconds to follow. Slowing too
 * brief for it to follow gets none.
 */
export function wallUp(s: TrapRider): boolean {
  const trap = upcoming(s)
  if (!trap || s.traps.slowed || s.traps.spill) return false
  if (
    waits(s) &&
    (s.traps.easedSince ?? null) === null &&
    (s.traps.brakingSince !== null || !easing(s))
  )
    return false
  const wait =
    s.traps.brakingSince === null
      ? Math.max(0, brakePoint(s, trap) - s.meters) /
        (Math.max(s.speed, t.minPowerSpeed) * travelScale(s.layout))
      : 0
  if (wait > t.wallLeadSeconds) return false
  const ramp = ((1 - brakeLevel(s)) ** 2 * t.brakeRampSeconds) / 2
  const slowing = (s.speed - trap.targetKmh / 3.6) / brakeDecel(s)
  return slowing > 0 && wait + ramp + slowing > t.wallReleaseSeconds
}

const warnMeters = (s: TrapRider): number =>
  Math.max(t.warnMinMeters, t.warnSeconds * s.speed) * travelScale(s.layout)

export function trapView(s: TrapRider): {
  /** `ready` is at or under the target, with the corner still to come. */
  state: 'none' | 'warn' | 'ready' | 'braking' | 'cleared' | 'busted'
  targetKmh: number
  metersToCorner: number
  /** What a busted trap led to. */
  spill: SpillKind | null
} {
  const next = upcoming(s)
  const last = s.traps.results.at(-1)
  const lastTrap = last && trapAt(s, last.index)
  const show = (
    state: 'warn' | 'ready' | 'braking' | 'cleared' | 'busted',
    trap: SpeedTrap,
    spill: SpillKind | null = null,
  ) => ({
    state,
    targetKmh: trap.targetKmh,
    metersToCorner: Math.max(0, trap.cornerMeters - s.meters),
    spill,
  })
  if (lastTrap && s.traps.spill) return show('busted', lastTrap, s.traps.spill.kind)
  if (next && braking(s)) return show('braking', next)
  if (
    last &&
    lastTrap &&
    (s.meters < lastTrap.exitMeters || s.seconds - last.at < t.resultSeconds)
  ) {
    return show(last.cleared ? 'cleared' : 'busted', lastTrap, last.spill ?? null)
  }
  if (next && s.meters >= brakePoint(s, next) - warnMeters(s))
    return show(tooFast(s, next) ? 'warn' : 'ready', next)
  return {
    state: 'none',
    targetKmh: next?.targetKmh ?? 0,
    metersToCorner: next ? Math.max(0, next.cornerMeters - s.meters) : 0,
    spill: null,
  }
}

/**
 * When to stop pedaling for the next corner, or null when there is nothing to do yet. `soon` counts down to the
 * braking point at the rider's speed right now, `now` is past it with the pedals still turning.
 * `repair` is for a broken bike, which is only fixed while the pedals are still.
 */
export type StopCue =
  | { kind: 'soon' | 'now' | 'coasting'; seconds: number; targetKmh: number }
  | { kind: 'repair'; issue: BikeIssue; seconds: number; pedaling: boolean }

export function stopCue(s: TrapRider): StopCue | null {
  const { spill } = s.traps
  if (spill)
    return isIssue(spill.kind)
      ? {
          kind: 'repair',
          issue: spill.kind,
          seconds: Math.ceil(spill.repair),
          pedaling: !pedalsStill(s),
        }
      : null
  const next = upcoming(s)
  if (!next) return null
  if (s.traps.brakingSince !== null) {
    const over = s.speed * 3.6 - next.targetKmh
    const cue = (kind: 'now' | 'coasting') => ({ kind, seconds: 0, targetKmh: next.targetKmh })
    // Coasting stays right all the way to the corner: the brake holds the target, and pedaling again would pass it.
    if (idle(s)) return over > -t.slowEnoughKmh ? cue('coasting') : null
    return over > t.toleranceKmh / 2 ? cue('now') : null
  }
  if (!wouldBust(s, next)) return null
  const seconds = (brakePoint(s, next) - s.meters) / (s.speed * travelScale(s.layout))
  return seconds > t.countdownSeconds
    ? null
    : { kind: 'soon', seconds: Math.max(1, Math.ceil(seconds)), targetKmh: next.targetKmh }
}

/** How a trap's banner over the road looks: `index` is its place in the layout, the same on every lap. */
export type TrapSign = {
  index: number
  state: 'slow' | 'stop' | 'ready' | 'cleared' | 'busted'
  /** For the next corner: how many meters before it the rider has to ease off. The road is red from there on. */
  brake?: number
}

/**
 * Where to ease off, in meters before the corner. Past that point it covers the road left, though a
 * slowing rider's own braking point moves on. 0 when nothing is needed; Unity keeps the red that is already there.
 */
function redMeters(s: TrapRider, trap: SpeedTrap): number {
  if (!wouldBust(s, trap)) return 0
  const left = trap.cornerMeters - s.meters
  const needed = trap.cornerMeters - brakePoint(s, trap)
  return Math.round(s.traps.brakingSince === null ? needed : Math.max(needed, left))
}

/** How the next corner stands once its warning starts: too fast, time to stop pedaling, or slow enough. */
export function approach(s: TrapRider): 'slow' | 'stop' | 'ready' | null {
  const next = upcoming(s)
  if (!next || s.meters < brakePoint(s, next) - warnMeters(s)) return null
  return !wouldBust(s, next) ? 'ready' : braking(s) ? 'stop' : 'slow'
}

/**
 * The approach the rider should be told about. A Spill holds back all but a corner they still have to slow for, and a
 * repair holds that back too: it needs their legs still, and the Dog isn't moving.
 */
export function warning(s: TrapRider): ReturnType<typeof approach> {
  const state = approach(s)
  const { spill } = s.traps
  return spill && (spill.repair > 0 || state === 'ready') ? null : state
}

/** The lit banners: the corner just taken, and the next one once its warning starts. The rest are unlit. */
export function trapSigns(s: TrapRider): TrapSign[] {
  const signs: TrapSign[] = []
  const count = s.layout.traps.length
  const last = s.traps.results.at(-1)
  if (last && s.seconds - last.at < t.resultSeconds)
    signs.push({ index: last.index % count, state: last.cleared ? 'cleared' : 'busted' })
  const state = approach(s)
  const next = upcoming(s)
  if (state && next) signs.push({ index: s.traps.next % count, state, brake: redMeters(s, next) })
  return signs
}

/** True from the warning until the corner ends and the rider is up again, so the demo clock can drop to ×1. */
export function nearTrap(s: TrapRider): boolean {
  if (s.traps.spill) return true
  const last = s.traps.results.at(-1)
  const lastTrap = last && trapAt(s, last.index)
  if (lastTrap && s.meters < lastTrap.exitMeters) return true
  const next = upcoming(s)
  return (
    next !== undefined &&
    s.meters >= brakePoint(s, next) - warnMeters(s) &&
    s.meters < next.exitMeters
  )
}

/** On the way into a corner, from its warning on. Not while sliding or fixing the bike from the last one. */
export const nearingCorner = (s: TrapRider): boolean =>
  !s.traps.spill && (warning(s) !== null || s.traps.brakingSince !== null)
