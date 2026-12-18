import { regions } from '../design/theme'
import type { RaceStyle, RivalQuirk } from '../game/challengeSim'
import { layouts, type TrackId } from '../race/layouts'
import type { TrackLayout } from '../race/trackProgress'

export type RideLength = 'short' | 'standard' | 'long'

export const demo = {
  challengeSeconds: 60,
  /** Long enough to read three Upgrades. */
  recoverySeconds: 15,
  warmupSeconds: 4,
  cooldownSeconds: 3,
  /** The Dog's speed outside Challenges, where 1 is riding the Plan. */
  cruiseSpeed: 0.75,
  minutes: { warmup: 10, recovery: 4, cooldown: 5 },
} as const

/** The Level Types the demo can ride. */
export type RideType = 'Threshold' | 'Endurance'

type RideTypeInfo = {
  region: string
  track: TrackId
  layout: TrackLayout
  style: RaceStyle
  challengeMinutes: number
  /** Share of FTP for the first Challenge, the rise per Depth, and the limit. */
  pct: { base: number; perDepth: number; cap: number; vary: number }
  boss: { name: string; quirk: RivalQuirk; quirkText: string; extraPct: number; pace: number; pacePerDepth: number }
  /** One line on how to win here. */
  hint: string
}

export const rideTypes: Record<RideType, RideTypeInfo> = {
  Threshold: {
    region: regions.Threshold.name, track: 'furnace', layout: layouts.furnace, style: 'power', challengeMinutes: 8,
    pct: { base: 0.95, perDepth: 0.02, cap: 1.1, vary: 0.03 },
    boss: { name: 'Big Ember', quirk: 'closer', quirkText: 'Furnace District Boss: a brutal last third', extraPct: 0.07, pace: 1.06, pacePerDepth: 0.02 },
    hint: 'Hold PEDAL for a Pass. PUSH harder to catch your Rival.',
  },
  Endurance: {
    region: regions.Endurance.name, track: 'blue-hour', layout: layouts['blue-hour'], style: 'spin', challengeMinutes: 12,
    pct: { base: 0.65, perDepth: 0.01, cap: 0.74, vary: 0.01 },
    boss: { name: 'Harbor Mistress', quirk: 'steady', quirkText: 'Blue Hour Boss: never slows down', extraPct: 0.03, pace: 1.04, pacePerDepth: 0.015 },
    hint: 'Easy watts, all race long. SPIN faster, not harder, to catch your Rival.',
  },
}

export const rideLengths: Record<RideLength, { label: string; challenges: number }> = {
  short: { label: 'Short', challenges: 3 },
  standard: { label: 'Standard', challenges: 5 },
  long: { label: 'Long', challenges: 7 },
}

export function rideMinutes(type: RideType, length: RideLength): number {
  const { challenges } = rideLengths[length]
  return demo.minutes.warmup + challenges * rideTypes[type].challengeMinutes + (challenges - 1) * demo.minutes.recovery + demo.minutes.cooldown
}

export type PlannedChallenge = {
  name: string
  quirk: RivalQuirk
  quirkText: string
  pctFtp: number
  rivalPace: number
  isBoss: boolean
  /** The rival's rim light and trail color. */
  tint: string
}

const rivals: { name: string; quirk: RivalQuirk; quirkText: string }[] = [
  { name: 'Sparky', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Tread', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Moxie', quirk: 'closer', quirkText: 'Saves it for the finish' },
  { name: 'Rocket', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Biscuit', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Nova', quirk: 'closer', quirkText: 'Saves it for the finish' },
]

/** The demo's Plan: deeper Depth never makes it easier. */
export function planChallenges(type: RideType, length: RideLength, depth: number, seed: number): PlannedChallenge[] {
  const { pct, boss } = rideTypes[type]
  const at = (extra: number) => Math.min(pct.cap, pct.base + pct.perDepth * (depth - 1) + extra)
  const list: PlannedChallenge[] = []
  for (let i = 0; i < rideLengths[length].challenges - 1; i++) {
    list.push({
      ...rivals[(seed + i) % rivals.length]!,
      pctFtp: at(pct.vary * (i % 3)),
      rivalPace: 1.02 + 0.01 * depth,
      isBoss: false,
      tint: '#AC8AFF',
    })
  }
  list.push({
    name: boss.name, quirk: boss.quirk, quirkText: boss.quirkText,
    pctFtp: Math.min(pct.cap + 0.05, at(0) + boss.extraPct),
    rivalPace: boss.pace + boss.pacePerDepth * depth,
    isBoss: true,
    tint: regions[type].accent,
  })
  return list
}
