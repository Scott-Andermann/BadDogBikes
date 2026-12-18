// Demo-only Challenge simulator: a stand-in for the Ride Engine and Simulated Trainer.
// Holding "pedal" makes simulated power track the target, like a rider in ERG.
// Rig stats reach only race distance and Surge charges; targets and Compliance ignore them (ADR 0001).

export type RivalQuirk = 'steady' | 'starter' | 'closer'

export type ChallengeConfig = {
  planWatts: number
  ftp: number
  durationS: number
  charges: number
  burstMultiplier: number
  firstSurgeDouble: boolean
  rivalPace: number
  rivalQuirk: RivalQuirk
}

export type ChallengeState = ChallengeConfig & {
  t: number
  power: number
  cadence: number
  surgeUntil: number
  surgesUsed: number
  compliantTime: number
  dogDist: number
  rivalDist: number
}

export const sim = {
  surgeBoost: 0.1,
  surgeCapFtp: 1.5,
  surgeSeconds: 3,
  surgeExtraSpeed: 0.25,
  tolerance: 0.1,
  cadenceFloor: 60,
  passCompliance: 0.8,
  responseSeconds: 0.8,
  idleFraction: 0.35,
} as const

export const createChallenge = (config: ChallengeConfig): ChallengeState => ({
  ...config, t: 0, power: config.planWatts, cadence: 90, surgeUntil: -1, surgesUsed: 0, compliantTime: 0, dogDist: 0, rivalDist: 0,
})

export const isSurging = (s: ChallengeState): boolean => s.t < s.surgeUntil

/** Current ERG target: the Plan, raised by an active Surge up to the cap, and never below the Plan. */
export function targetWatts(s: ChallengeState): number {
  if (!isSurging(s)) return s.planWatts
  return Math.max(s.planWatts, Math.min(s.planWatts * (1 + sim.surgeBoost), s.ftp * sim.surgeCapFtp))
}

export function surge(s: ChallengeState): ChallengeState {
  if (isSurging(s) || s.surgesUsed >= s.charges || s.t >= s.durationS) return s
  return { ...s, surgeUntil: s.t + sim.surgeSeconds, surgesUsed: s.surgesUsed + 1 }
}

function rivalSpeed(s: ChallengeState): number {
  const progress = s.t / s.durationS
  const shape =
    s.rivalQuirk === 'starter' ? (progress < 1 / 3 ? 1.08 : 0.96)
    : s.rivalQuirk === 'closer' ? (progress < 2 / 3 ? 0.97 : 1.06)
    : 1
  return s.rivalPace * shape
}

export function stepChallenge(s: ChallengeState, dt: number, input: { pedaling: boolean }): ChallengeState {
  if (s.t >= s.durationS) return s
  const target = targetWatts(s)
  const wobble = 1 + 0.03 * Math.sin(s.t * 2.3)
  const goal = input.pedaling ? target * wobble : s.planWatts * sim.idleFraction
  const k = Math.min(1, dt / sim.responseSeconds)
  const power = s.power + (goal - s.power) * k
  const cadence = s.cadence + ((input.pedaling ? 90 : 45) - s.cadence) * k
  const compliant = Math.abs(power - target) <= sim.tolerance * target && cadence >= sim.cadenceFloor

  const surgeGain = isSurging(s)
    ? sim.surgeExtraSpeed * s.burstMultiplier * (s.firstSurgeDouble && s.surgesUsed === 1 ? 2 : 1)
    : 0
  const dogSpeed = Math.min(power / s.planWatts, 1.15) + surgeGain

  return {
    ...s,
    t: Math.min(s.durationS, s.t + dt),
    power,
    cadence,
    compliantTime: s.compliantTime + (compliant ? dt : 0),
    dogDist: s.dogDist + dogSpeed * dt,
    rivalDist: s.rivalDist + rivalSpeed(s) * dt,
  }
}

export const compliance = (s: ChallengeState): number => (s.t === 0 ? 1 : s.compliantTime / s.t)

export function finishChallenge(s: ChallengeState) {
  const passed = compliance(s) >= sim.passCompliance
  const dogAhead = s.dogDist > s.rivalDist
  return { passed, dogAhead, raceWon: passed && dogAhead, surged: s.surgesUsed > 0, compliance: compliance(s) }
}
