import { regions, type LevelType } from '../design/theme'
import type { RivalQuirk } from '../game/challengeSim'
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
  minutes: { warmup: 10, cooldown: 5 },
  /** The Ramp Test runs this many times faster than real life. */
  rampSpeedup: 6,
  rampMinutes: { warmup: 5, cooldown: 5 },
  /** The simulated rider's real FTP, for the Ramp Test to find. */
  riderFtp: 265,
} as const

export type RideType = LevelType

type RideTypeInfo = {
  region: string
  track: TrackId
  layout: TrackLayout
  challengeMinutes: number
  recoveryMinutes: number
  /** Challenges per Ride length; short, hard Challenges need more of them. */
  challenges: Record<RideLength, number>
  /** Share of FTP for the first Challenge, the rise per Depth, and the limit. */
  pct: { base: number; perDepth: number; cap: number; vary: number }
  boss: { name: string; quirk: RivalQuirk; quirkText: string; extraPct: number; pace: number; pacePerDepth: number }
  /** One line on how to win here. */
  hint: string
}

export const rideTypes: Record<RideType, RideTypeInfo> = {
  Threshold: {
    region: regions.Threshold.name, track: 'furnace', layout: layouts.furnace, challengeMinutes: 8, recoveryMinutes: 4,
    challenges: { short: 3, standard: 5, long: 7 },
    pct: { base: 0.95, perDepth: 0.02, cap: 1.1, vary: 0.03 },
    boss: { name: 'Big Ember', quirk: 'closer', quirkText: 'Furnace District Boss: a brutal last third', extraPct: 0.07, pace: 1.06, pacePerDepth: 0.02 },
    hint: 'Hold PEDAL for a Pass. PUSH harder to catch your Rival.',
  },
  Endurance: {
    region: regions.Endurance.name, track: 'blue-hour', layout: layouts['blue-hour'], challengeMinutes: 12, recoveryMinutes: 4,
    challenges: { short: 3, standard: 5, long: 7 },
    pct: { base: 0.65, perDepth: 0.01, cap: 0.74, vary: 0.01 },
    boss: { name: 'Harbor Mistress', quirk: 'steady', quirkText: 'Blue Hour Boss: never slows down', extraPct: 0.03, pace: 1.04, pacePerDepth: 0.015 },
    hint: 'Easy watts, all race long. Ride a little harder to catch your Rival.',
  },
  'VO2 Max': {
    region: regions['VO2 Max'].name, track: 'violet-heights', layout: layouts['violet-heights'], challengeMinutes: 3, recoveryMinutes: 3,
    challenges: { short: 4, standard: 6, long: 8 },
    pct: { base: 1.08, perDepth: 0.01, cap: 1.15, vary: 0.01 },
    boss: { name: 'Duchess Volt', quirk: 'starter', quirkText: 'Violet Heights Boss: attacks from the gun', extraPct: 0.04, pace: 1.05, pacePerDepth: 0.02 },
    hint: 'Short and savage. Hold PEDAL for a Pass, and save your PUSH for when the Rival fades.',
  },
}

export const rideLengths: Record<RideLength, string> = { short: 'Short', standard: 'Standard', long: 'Long' }

export function rideMinutes(type: RideType, length: RideLength): number {
  const { challenges, challengeMinutes, recoveryMinutes } = rideTypes[type]
  return demo.minutes.warmup + challenges[length] * challengeMinutes + (challenges[length] - 1) * recoveryMinutes + demo.minutes.cooldown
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
  const { pct, boss, challenges } = rideTypes[type]
  const at = (extra: number) => Math.min(pct.cap, pct.base + pct.perDepth * (depth - 1) + extra)
  const list: PlannedChallenge[] = []
  for (let i = 0; i < challenges[length] - 1; i++) {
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
