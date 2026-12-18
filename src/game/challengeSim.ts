// Demo-only Challenge simulator: a stand-in for the Ride Engine and Simulated Trainer.
// Holding "pedal" makes simulated power track the target, like a rider in ERG.
// Rig stats reach only race distance and the number of Shortcuts; the Plan and Compliance ignore them (ADR 0001).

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
}

export type ChallengeState = ChallengeConfig & {
  t: number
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
  ...config, t: 0, power: config.planWatts, cadence: 90, active: null, taken: [], compliantTime: 0, shortcutGain: 0, dogDist: 0, rivalDist: 0,
})

/** The Shortcut that can be taken right now, if any. */
export function openShortcut(s: ChallengeState): number | null {
  if (s.active) return null
  const index = s.shortcuts.findIndex((spot, i) => !s.taken.includes(i) && s.t >= spot.opensAt && s.t < spot.closesAt)
  return index === -1 ? null : index
}

export const onShortcut = (s: ChallengeState): boolean => s.active !== null && s.t < s.active.until

/** Current ERG target: the Plan, raised while on a Shortcut up to the cap, and never below the Plan. */
export function targetWatts(s: ChallengeState): number {
  if (!onShortcut(s)) return s.planWatts
  return Math.max(s.planWatts, Math.min(s.planWatts * (1 + sim.shortcutRaise), s.ftp * sim.shortcutCapFtp))
}

export function takeShortcut(s: ChallengeState): ChallengeState {
  const index = openShortcut(s)
  if (index === null) return s
  return { ...s, active: { index, until: s.t + s.shortcuts[index]!.duration }, taken: [...s.taken, index] }
}

function rivalSpeed(s: ChallengeState): number {
  const progress = s.t / s.durationS
  const shape =
    s.rivalQuirk === 'starter' ? (progress < 1 / 3 ? 1.08 : 0.96)
    : s.rivalQuirk === 'closer' ? (progress < 2 / 3 ? 0.97 : 1.06)
    : 1
  return s.rivalPace * shape
}

/** `atPlan`: the scripted rider ignores a Shortcut's raise and rides the Plan's watts. */
export function stepChallenge(s: ChallengeState, dt: number, input: { pedaling: boolean; atPlan?: boolean }): ChallengeState {
  if (s.t >= s.durationS) return s
  const target = targetWatts(s)
  const wobble = 1 + 0.03 * Math.sin(s.t * 2.3)
  const goal = input.pedaling ? (input.atPlan ? s.planWatts : target) * wobble : s.planWatts * sim.idleFraction
  const k = Math.min(1, dt / sim.responseSeconds)
  const power = s.power + (goal - s.power) * k
  const cadence = s.cadence + ((input.pedaling ? 90 : 45) - s.cadence) * k

  // On a Shortcut, anything from the Plan's lower tolerance up to the raised target's upper tolerance
  // complies: missing the raised target never costs the Pass.
  const low = s.planWatts * (1 - sim.tolerance)
  const high = target * (1 + sim.tolerance)
  const compliant = power >= low && power <= high && cadence >= sim.cadenceFloor

  const holding = onShortcut(s) && power >= target * sim.shortcutHold
  const firstOfRun = s.firstShortcutDouble && s.taken.length === 1
  const gainSpeed = holding ? sim.shortcutSpeed * s.burstMultiplier * (firstOfRun ? 2 : 1) : 0
  const dogSpeed = Math.min(power / s.planWatts, 1.15) + gainSpeed
  const t = Math.min(s.durationS, s.t + dt)

  return {
    ...s,
    t,
    power,
    cadence,
    active: s.active && t >= s.active.until ? null : s.active,
    compliantTime: s.compliantTime + (compliant ? dt : 0),
    shortcutGain: s.shortcutGain + gainSpeed * dt,
    dogDist: s.dogDist + dogSpeed * dt,
    rivalDist: s.rivalDist + rivalSpeed(s) * dt,
  }
}

export const compliance = (s: ChallengeState): number => (s.t === 0 ? 1 : s.compliantTime / s.t)

export function finishChallenge(s: ChallengeState) {
  const passed = compliance(s) >= sim.passCompliance
  const dogAhead = s.dogDist > s.rivalDist
  return { passed, dogAhead, raceWon: passed && dogAhead, tookShortcut: s.taken.length > 0, compliance: compliance(s) }
}
