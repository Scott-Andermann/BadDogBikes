// Demo-only Challenge simulator: a stand-in for the Ride Engine and Simulated Trainer.
// Challenges don't use ERG: the trainer sets a resistance and the rider sets the power (ADR 0004). Here,
// "pedal" rides the target and "push" rides above it until the simulated legs tire.
// Rig stats reach only race distance and the number of Shortcuts; the Plan and Compliance ignore them (ADR 0001).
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
  style?: RaceStyle
}

/**
 * How the rider gains ground beyond riding the Plan. `power`: ride harder. `spin`: pedal faster at the
 * same watts, so an Endurance Ride stays in its zone (ADR 0006).
 */
export type RaceStyle = 'power' | 'spin'

export type ChallengeState = ChallengeConfig & {
  boosts: RaceBoosts
  style: RaceStyle
  t: number
  /** Race speed over the last step, where 1 is riding the Plan. */
  speed: number
  /** Simulated rider's freshness, 0–1. Only the demo has this; a real rider brings their own. */
  legs: number
  autopilot: { until: number; speed: number } | null
  autopilotsLeft: number
  /** Autopilot seconds, left out of Compliance. */
  restTime: number
  trailedAtHalf: boolean
  power: number
  cadence: number
  /** Index into `shortcuts` of the Shortcut being ridden, with its end time. */
  active: { index: number; until: number } | null
  taken: number[]
  compliantTime: number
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
  tolerance: 0.1,
  cadenceFloor: 60,
  passCompliance: 0.8,
  responseSeconds: 0.8,
  idleFraction: 0.35,
  /** Fastest race speed from power alone, so overcooking a Challenge stops paying off. */
  maxPowerSpeed: 1.15,
  pushRaise: 0.15,
  /** Seconds of full pushing the simulated legs last, and how long they take to come back. */
  pushSeconds: 20,
  pushRecovery: 40,
  /** In `spin` races: power stops adding speed just above the Plan, and cadence from 90 to 100 rpm does instead. */
  maxSpinPowerSpeed: 1.03,
  spinSpeed: 0.15,
  spinBaseCadence: 90,
  spinCadence: 100,
  /** Trainer load on Autopilot, as a share of the Plan. */
  autopilotLoad: 0.5,
  /** How close behind the Rival, in race units, Slipstream works. */
  draftRange: 3,
} as const

/**
 * Places up to `count` Shortcuts at random times. They never overlap, even if every one is taken,
 * and each one opens early enough to be taken before the Challenge ends.
 */
export function scheduleShortcuts(count: number, durationS: number, random: () => number): ShortcutSpot[] {
  const spots: ShortcutSpot[] = []
  let earliest = 4 + random() * 8
  for (let i = 0; i < count; i++) {
    const opensAt = earliest
    if (opensAt + sim.shortcutWindow > durationS - 2) break
    const duration = sim.shortcutMin + random() * (sim.shortcutMax - sim.shortcutMin)
    spots.push({ opensAt, closesAt: opensAt + sim.shortcutWindow, duration })
    earliest = opensAt + sim.shortcutWindow + duration + 2 + random() * 6
  }
  return spots
}

export const createChallenge = (config: ChallengeConfig): ChallengeState => ({
  boosts: noBoosts, style: 'power', ...config,
  planWatts: Math.max(config.planWatts, Math.min(config.planWatts * (config.boosts?.target ?? 1), config.ftp * sim.shortcutCapFtp)),
  speed: 1, legs: 1, autopilot: null, autopilotsLeft: config.boosts?.autopilots ?? 0, restTime: 0, trailedAtHalf: false,
  t: 0, power: config.planWatts, cadence: 90, active: null, taken: [], compliantTime: 0, shortcutGain: 0, dogDist: 0, rivalDist: 0,
})

/** The Shortcut that can be taken right now, if any. */
export function openShortcut(s: ChallengeState): number | null {
  if (s.active) return null
  const index = s.shortcuts.findIndex((spot, i) => !s.taken.includes(i) && s.t >= spot.opensAt && s.t < spot.closesAt)
  return index === -1 ? null : index
}

export const onShortcut = (s: ChallengeState): boolean => s.active !== null && s.t < s.active.until

export const onAutopilot = (s: ChallengeState): boolean => s.autopilot !== null && s.t < s.autopilot.until

/** Uses an Autopilot charge: easy pedaling for 10 s while the Dog keeps its current speed. */
export function startAutopilot(s: ChallengeState): ChallengeState {
  if (s.autopilotsLeft <= 0 || onAutopilot(s) || onShortcut(s)) return s
  return { ...s, autopilotsLeft: s.autopilotsLeft - 1, autopilot: { until: s.t + upgradeTuning.autopilotSeconds, speed: s.speed } }
}

/** Current target: the Plan, raised while on a Shortcut up to the cap. Only Autopilot goes below the Plan. */
export function targetWatts(s: ChallengeState): number {
  if (onAutopilot(s)) return s.planWatts * sim.autopilotLoad
  if (!onShortcut(s) || s.style === 'spin') return s.planWatts
  return Math.max(s.planWatts, Math.min(s.planWatts * (1 + sim.shortcutRaise), s.ftp * sim.shortcutCapFtp))
}

/** True while the rider does what a Shortcut asks: hold its raised watts, or spin at 100 rpm in a `spin` race. */
export function holdingShortcut(s: ChallengeState): boolean {
  if (!onShortcut(s)) return false
  return s.style === 'spin'
    ? s.cadence >= sim.spinCadence && s.power >= s.planWatts * (1 - sim.tolerance)
    : s.power >= targetWatts(s) * sim.shortcutHold
}

export function takeShortcut(s: ChallengeState): ChallengeState {
  const index = openShortcut(s)
  if (index === null) return s
  return { ...s, autopilot: null, active: { index, until: s.t + s.shortcuts[index]!.duration }, taken: [...s.taken, index] }
}

function rivalSpeed(s: ChallengeState): number {
  const progress = s.t / s.durationS
  if (progress < s.boosts.distraction) return 0
  const shape =
    s.rivalQuirk === 'starter' ? (progress < 1 / 3 ? 1.08 : 0.96)
    : s.rivalQuirk === 'closer' ? (progress < 2 / 3 ? 0.97 : 1.06)
    : 1
  return s.rivalPace * shape
}

/** `atPlan`: the scripted rider ignores a Shortcut's raise and rides the Plan's watts. */
export function stepChallenge(s: ChallengeState, dt: number, input: { pedaling: boolean; push?: boolean; atPlan?: boolean }): ChallengeState {
  if (s.t >= s.durationS) return s
  const target = targetWatts(s)
  const wobble = 1 + 0.03 * Math.sin(s.t * 2.3)
  const resting = onAutopilot(s)
  const effort = input.push && !resting ? Math.min(1, s.legs * 5) : 0
  const spin = s.style === 'spin'
  const pushed = spin ? target : Math.max(target, Math.min(target * (1 + sim.pushRaise * effort), s.ftp * sim.shortcutCapFtp))
  const goal = input.pedaling || input.push ? (input.atPlan ? s.planWatts : pushed) * wobble : s.planWatts * sim.idleFraction
  const legs = Math.min(1, Math.max(0, s.legs + dt * ((1 - effort) / sim.pushRecovery - effort / sim.pushSeconds)))
  const k = Math.min(1, dt / sim.responseSeconds)
  const power = s.power + (goal - s.power) * k
  const cadence = s.cadence + ((input.push ? (spin ? 90 + 14 * effort : 98) : input.pedaling ? 90 : 45) - s.cadence) * k

  // The Plan is a floor: riding harder, or missing a Shortcut's raised target, never costs the Pass.
  const compliant = power >= s.planWatts * (1 - sim.tolerance) && cadence >= sim.cadenceFloor

  const holding = holdingShortcut({ ...s, power, cadence })
  const firstOfRun = s.firstShortcutDouble && s.taken.length === 1
  const gainSpeed = holding ? sim.shortcutSpeed * s.burstMultiplier * (firstOfRun ? 2 : 1) : 0
  const spinning = Math.min(1, Math.max(0, (cadence - sim.spinBaseCadence) / (sim.spinCadence - sim.spinBaseCadence)))
  const powerSpeed = spin
    ? Math.min(power / s.planWatts, sim.maxSpinPowerSpeed) + sim.spinSpeed * spinning
    : Math.min(power / s.planWatts, sim.maxPowerSpeed)
  const gap = s.rivalDist - s.dogDist
  const draft = gap > 0 && gap <= sim.draftRange ? s.boosts.draft : 0
  const dogSpeed = resting ? s.autopilot!.speed : (powerSpeed + gainSpeed + draft) * s.boosts.speed
  const t = Math.min(s.durationS, s.t + dt)
  const half = s.durationS / 2

  return {
    ...s,
    t,
    power,
    cadence,
    speed: dogSpeed,
    legs,
    autopilot: s.autopilot && t >= s.autopilot.until ? null : s.autopilot,
    restTime: s.restTime + (resting ? dt : 0),
    trailedAtHalf: s.t < half && t >= half ? gap > 0 : s.trailedAtHalf,
    active: s.active && t >= s.active.until ? null : s.active,
    compliantTime: s.compliantTime + (compliant && !resting ? dt : 0),
    shortcutGain: s.shortcutGain + gainSpeed * dt,
    dogDist: s.dogDist + dogSpeed * dt,
    rivalDist: s.rivalDist + rivalSpeed(s) * dt,
  }
}

export const compliance = (s: ChallengeState): number => {
  const judged = s.t - s.restTime
  return judged <= 0 ? 1 : s.compliantTime / judged
}

export function finishChallenge(s: ChallengeState) {
  const passed = compliance(s) >= sim.passCompliance
  const dogAhead = s.dogDist > s.rivalDist
  return { passed, dogAhead, raceWon: passed && dogAhead, comeback: dogAhead && s.trailedAtHalf, tookShortcut: s.taken.length > 0, shortcutsTaken: s.taken.length, compliance: compliance(s) }
}
