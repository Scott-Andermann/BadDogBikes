// The race inside a Challenge: distances, Shortcuts and Autopilot, from the rider's measured watts.
// Challenges don't use ERG: the rider sets the power (ADR 0004). Whether the Challenge is a Pass is
// decided in src/core/compliance.ts; Rig stats and Upgrades never reach it (ADR 0001).
import { noBoosts, upgradeTuning, type RaceBoosts } from './upgrades'

export type RivalQuirk = 'steady' | 'starter' | 'closer'

/** One Shortcut that opens during a Challenge. Times are seconds from the Challenge start. */
export type ShortcutSpot = { opensAt: number; closesAt: number; duration: number }

export type ChallengeConfig = {
  planWatts: number
  ftp: number
  durationS: number
  shortcuts: ShortcutSpot[]
  burstMultiplier: number
  firstShortcutDouble: boolean
  rivalPace: number
  rivalQuirk: RivalQuirk
  /** Effects of Upgrades held this Run. */
  boosts?: RaceBoosts
}

export type ChallengeState = ChallengeConfig & {
  boosts: RaceBoosts
  t: number
  /** Race speed over the last step as it would be on the flat, where 1 is riding the Plan. */
  speed: number
  /** Race speed over the last step with the slope counted: how fast the road goes by. */
  groundSpeed: number
  autopilot: { until: number; speed: number } | null
  autopilotsLeft: number
  trailedAtHalf: boolean
  power: number
  cadence: number
  /** Index into `shortcuts` of the Shortcut being ridden, with its end time. */
  active: { index: number; until: number } | null
  taken: number[]
  shortcutGain: number
  dogDist: number
  rivalDist: number
}

export const sim = {
  shortcutRaise: 0.1,
  shortcutCapFtp: 1.5,
  shortcutWindow: 8,
  shortcutMin: 20,
  shortcutMax: 30,
  /** Extra race speed while holding a Shortcut's raised target, before Burst. */
  shortcutSpeed: 0.12,
  /** Power must be at least this share of the raised target to gain ground. */
  shortcutHold: 0.97,
  /** Every Challenge is this many race units long at the Plan's watts, so its gaps mean the same at any length. */
  raceSeconds: 60,
  /** Fastest race speed from power alone, so overcooking a Challenge stops paying off. */
  maxPowerSpeed: 1.15,
  /** Extra time each meter takes per unit of slope: a 10% climb takes 20% longer, a 10% descent 20% less. */
  slopeCost: 2,
  /** Steepest simulated slope, up or down. */
  maxSlope: 0.15,
  /** Trainer load on Autopilot, as a share of the Plan. */
  autopilotLoad: 0.5,
  /** How close behind the Rival, in race units, Slipstream works. */
  draftRange: 3,
} as const

export const createChallenge = (config: ChallengeConfig): ChallengeState => ({
  boosts: noBoosts,
  ...config,
  planWatts: Math.max(
    config.planWatts,
    Math.min(config.planWatts * (config.boosts?.target ?? 1), config.ftp * sim.shortcutCapFtp),
  ),
  speed: 1,
  groundSpeed: 1,
  autopilot: null,
  autopilotsLeft: config.boosts?.autopilots ?? 0,
  trailedAtHalf: false,
  t: 0,
  power: config.planWatts,
  cadence: 90,
  active: null,
  taken: [],
  shortcutGain: 0,
  dogDist: 0,
  rivalDist: 0,
})

/** The Shortcut that can be taken right now, if any. */
export function openShortcut(s: ChallengeState): number | null {
  if (s.active) return null
  const index = s.shortcuts.findIndex(
    (spot, i) => !s.taken.includes(i) && s.t >= spot.opensAt && s.t < spot.closesAt,
  )
  return index === -1 ? null : index
}

export const onShortcut = (s: ChallengeState): boolean => s.active !== null && s.t < s.active.until

export const onAutopilot = (s: ChallengeState): boolean =>
  s.autopilot !== null && s.t < s.autopilot.until

/** Uses an Autopilot charge: easy pedaling for 10 s while the Dog keeps its speed, or the Plan's if that is faster. */
export function startAutopilot(s: ChallengeState): ChallengeState {
  if (s.autopilotsLeft <= 0 || onAutopilot(s) || onShortcut(s)) return s
  return {
    ...s,
    autopilotsLeft: s.autopilotsLeft - 1,
    autopilot: {
      until: s.t + upgradeTuning.autopilotSeconds,
      speed: Math.max(s.speed, s.boosts.speed),
    },
  }
}

/** Current target: the Plan, raised while on a Shortcut up to the cap. Only Autopilot goes below the Plan. */
export function targetWatts(s: ChallengeState): number {
  if (onAutopilot(s)) return s.planWatts * sim.autopilotLoad
  if (!onShortcut(s)) return s.planWatts
  return Math.max(
    s.planWatts,
    Math.min(s.planWatts * (1 + sim.shortcutRaise), s.ftp * sim.shortcutCapFtp),
  )
}

/** True while the rider holds a Shortcut's raised watts. */
export const holdingShortcut = (s: ChallengeState): boolean =>
  onShortcut(s) && s.power >= targetWatts(s) * sim.shortcutHold

/**
 * How a simulated slope changes speed at the same watts, where 1 is the flat. Time per meter rises evenly
 * with slope, so a hill that ends at the height it began costs no time overall.
 */
export const slopeSpeed = (slope: number): number =>
  1 / (1 + sim.slopeCost * Math.min(sim.maxSlope, Math.max(-sim.maxSlope, slope)))

export function takeShortcut(s: ChallengeState): ChallengeState {
  const index = openShortcut(s)
  if (index === null) return s
  return {
    ...s,
    autopilot: null,
    active: { index, until: s.t + s.shortcuts[index]!.duration },
    taken: [...s.taken, index],
  }
}

function rivalSpeed(s: ChallengeState): number {
  const progress = s.t / s.durationS
  if (progress < s.boosts.distraction) return 0
  const shape =
    s.rivalQuirk === 'starter'
      ? progress < 1 / 3
        ? 1.08
        : 0.96
      : s.rivalQuirk === 'closer'
        ? progress < 2 / 3
          ? 0.97
          : 1.06
        : 1
  return s.rivalPace * shape
}

/**
 * Advances the race by `dt` seconds at the measured watts. Speed comes from watts and slope alone;
 * cadence never changes it (ADR 0006).
 */
export function stepChallenge(
  s: ChallengeState,
  dt: number,
  input: { watts: number; cadence: number; slope?: number },
): ChallengeState {
  if (s.t >= s.durationS) return s
  const { watts: power, cadence } = input
  const resting = onAutopilot(s)
  const holding = holdingShortcut({ ...s, power })
  const firstOfRun = s.firstShortcutDouble && s.taken.length === 1
  const gainSpeed = holding ? sim.shortcutSpeed * s.burstMultiplier * (firstOfRun ? 2 : 1) : 0
  const powerSpeed = Math.min(power / s.planWatts, sim.maxPowerSpeed)
  const gap = s.rivalDist - s.dogDist
  const draft = gap > 0 && gap <= sim.draftRange ? s.boosts.draft : 0
  const steadySpeed = resting ? s.autopilot!.speed : (powerSpeed + draft) * s.boosts.speed
  const gainedSpeed = gainSpeed * s.boosts.speed
  const onSlope = slopeSpeed(input.slope ?? 0)
  const t = Math.min(s.durationS, s.t + dt)
  const half = s.durationS / 2
  // Steady speeds build gaps over the whole Challenge, so they scale with its length. A Shortcut lasts
  // 20–30 s in any Challenge, so its gain does not.
  const perSecond = sim.raceSeconds / s.durationS

  return {
    ...s,
    t,
    power,
    cadence,
    speed: steadySpeed + gainedSpeed,
    groundSpeed: (steadySpeed + gainedSpeed) * onSlope,
    autopilot: s.autopilot && t >= s.autopilot.until ? null : s.autopilot,
    trailedAtHalf: s.t < half && t >= half ? gap > 0 : s.trailedAtHalf,
    active: s.active && t >= s.active.until ? null : s.active,
    shortcutGain: s.shortcutGain + gainSpeed * dt,
    dogDist: s.dogDist + (steadySpeed * perSecond + gainedSpeed) * onSlope * dt,
    rivalDist: s.rivalDist + rivalSpeed(s) * perSecond * dt,
  }
}

/** The race result. `passed` comes from the judge: a race is never won without a Pass. */
export function finishChallenge(s: ChallengeState, passed: boolean) {
  const dogAhead = s.dogDist > s.rivalDist
  return {
    passed,
    dogAhead,
    raceWon: passed && dogAhead,
    comeback: dogAhead && s.trailedAtHalf,
    tookShortcut: s.taken.length > 0,
    shortcutsTaken: s.taken.length,
  }
}
