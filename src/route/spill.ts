// Spills: what taking a Speed Trap's corner too fast does to a rider. The same for the rider and the NPCs.
import { routeTuning as t } from './routeTuning'

export type BikeIssue = 'flat' | 'chain'
export type SpillKind = 'fishtail' | 'spinout' | 'wipeout' | BikeIssue

export type Spill = {
  kind: SpillKind
  trapIndex: number
  /** Speed in m/s going in, and what is left of it after the slide. */
  from: number
  to: number
  /** Seconds since it began. */
  age: number
  /** Seconds of repair left; 0 when the bike is fine. */
  repair: number
}

export const isIssue = (kind: SpillKind): kind is BikeIssue => kind === 'flat' || kind === 'chain'

/** The chance, 0 to 1, of making a corner taken `overKmh` above its target. */
export function holdChance(overKmh: number): number {
  if (overKmh <= t.toleranceKmh) return 1
  return t.bestLuck * Math.max(0, (t.luckEndsKmh - overKmh) / (t.luckEndsKmh - t.toleranceKmh))
}

/** A rider's luck in one corner, 0 to 1. It follows from the seed, so the same Ride always goes the same way. */
export function cornerLuck(seed: number, trapIndex: number): number {
  const a = (seed + Math.imul(trapIndex + 1, 0x6d2b79f5)) >>> 0
  let x = Math.imul(a ^ (a >>> 15), 1 | a)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

/** What a corner taken `overKmh` above its target leads to, or null within the tolerance. */
export function spillFor(trapIndex: number, speedKmh: number, targetKmh: number): Spill | null {
  const overKmh = speedKmh - targetKmh
  if (overKmh <= t.toleranceKmh) return null
  // Either issue is as likely. It follows from the speed, so the same Race always goes the same way.
  const issue: BikeIssue = Math.floor(speedKmh * 1000) % 2 === 0 ? 'flat' : 'chain'
  const kind: SpillKind =
    overKmh <= t.fishtailKmh
      ? 'fishtail'
      : overKmh <= t.spinoutKmh
        ? 'spinout'
        : overKmh <= t.wipeoutKmh
          ? 'wipeout'
          : issue
  const to =
    kind === 'fishtail'
      ? (targetKmh / 3.6) * t.fishtailKeeps
      : kind === 'spinout'
        ? t.spinoutSpeed
        : 0
  const from = speedKmh / 3.6
  return {
    kind,
    trapIndex,
    from,
    to: Math.min(from, to),
    age: 0,
    repair: isIssue(kind) ? t.repairSeconds : 0,
  }
}

/**
 * Moves a Spill on and gives the rider's speed; `next` is null once they are riding again. A repair only counts while
 * the rider is `idle`, off the pedals.
 */
export function stepSpill(
  spill: Spill,
  idle: boolean,
  seconds: number,
): { speed: number; next: Spill | null } {
  const { slide, down } = t.spillSeconds[spill.kind]
  const age = spill.age + seconds
  const speed = spill.from + (spill.to - spill.from) * Math.min(1, age / slide)
  if (age < slide + down) return { speed, next: { ...spill, age } }
  const repairTime = Math.min(seconds, age - slide - down)
  const repair = idle ? Math.max(0, spill.repair - repairTime) : spill.repair
  return { speed, next: repair > 1e-6 ? { ...spill, age, repair } : null }
}
