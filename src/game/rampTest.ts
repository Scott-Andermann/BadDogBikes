// Ramp Test: the trainer raises the target in fixed steps (ERG, ADR 0004) and the rider holds on next to
// the Pacer for as long as they can. The best minute sets FTP. All times are seconds of real riding.

export const ramp = {
  startWatts: 100,
  stepWatts: 20,
  stepSeconds: 60,
  /** The rider is dropped after this long under this share of the step's target. */
  holdShare: 0.85,
  dropSeconds: 10,
  /** FTP as a share of the best minute. */
  ftpShare: 0.75,
  wattsPerKg: 2.5,
} as const

/** Simulated rider, demo only: above its own FTP it spends a fixed reserve, then fades. */
const legs = { reservePerFtpSquared: 0.17, fadeShare: 0.9, responseSeconds: 3 } as const

export const ftpLimits = { min: 60, max: 600 } as const
export const validFtp = (watts: number): boolean => watts >= ftpLimits.min && watts <= ftpLimits.max
export const estimateFtp = (weightKg: number): number => Math.round(weightKg * ramp.wattsPerKg)

export type RampState = {
  t: number
  power: number
  cadence: number
  /** The simulated rider's FTP and how fresh it is, 0–1. */
  legsFtp: number
  freshness: number
  /** When the rider last fell under the step, or null while holding on. */
  shortSince: number | null
  over: boolean
  /** How far ahead the Pacer is, in seconds of riding. */
  pacerGap: number
  /** Total joules ridden by each moment, oldest first. */
  work: { t: number; joules: number }[]
}

export const createRamp = ({ legsFtp }: { legsFtp: number }): RampState => ({
  t: 0,
  power: ramp.startWatts,
  cadence: 90,
  legsFtp,
  freshness: 1,
  shortSince: null,
  over: false,
  pacerGap: 0,
  work: [{ t: 0, joules: 0 }],
})

export const rampStep = (t: number): number => Math.floor(t / ramp.stepSeconds)
export const rampTarget = (t: number): number => ramp.startWatts + ramp.stepWatts * rampStep(t)

/** Advances the test. `watts` is a measured power; `pedaling` lets the simulated rider make it. */
export function stepRamp(
  s: RampState,
  dt: number,
  input: { watts: number } | { pedaling: boolean },
): RampState {
  if (s.over) return s
  const target = rampTarget(s.t)
  const rider = 'watts' in input ? { power: input.watts } : simulate(s, dt, target, input.pedaling)
  const { power } = rider
  const t = s.t + dt
  const shortSince = power < target * ramp.holdShare ? (s.shortSince ?? s.t) : null
  const last = s.work[s.work.length - 1]!
  const behind = 1 - power / target
  return {
    ...s,
    ...rider,
    t,
    shortSince,
    over: shortSince !== null && t - shortSince >= ramp.dropSeconds - 1e-6,
    // Trainer lag at each new step is not the rider losing ground, so the Dog closes small gaps.
    pacerGap: Math.max(0, s.pacerGap + (behind > 1 - ramp.holdShare ? behind : -0.1) * dt),
    work: [...s.work, { t, joules: last.joules + power * dt }],
  }
}

function simulate(s: RampState, dt: number, target: number, pedaling: boolean) {
  const spent = s.freshness <= 0
  const goal = !pedaling ? 0 : spent ? Math.min(target, s.legsFtp * legs.fadeShare) : target
  const k = Math.min(1, dt / legs.responseSeconds)
  const power = s.power + (goal - s.power) * k
  return {
    power,
    cadence: s.cadence + ((!pedaling ? 0 : spent ? 62 : 90) - s.cadence) * k,
    // Once spent, the legs stay spent for the rest of the test.
    freshness: spent
      ? 0
      : Math.min(
          1,
          s.freshness - ((power - s.legsFtp) * dt) / (legs.reservePerFtpSquared * s.legsFtp ** 2),
        ),
  }
}

/** Ends the test because the rider says so. If they were already dropping off, it ended when that began. */
export const endRamp = (s: RampState): RampState =>
  s.over ? s : { ...s, over: true, shortSince: s.shortSince ?? s.t }

export type RampResult = { bestMinuteWatts: number; ftp: number }

/** The best minute before the rider was dropped, or null if they never rode a full one. */
export function rampResult({ work, shortSince, over }: RampState): RampResult | null {
  if (!over) return null
  const held = work.filter((w) => w.t <= shortSince! + 1e-6)
  let best = 0
  let from = 0
  for (const end of held) {
    const start = end.t - 60
    if (start < -1e-6) continue
    while (from + 1 < held.length && held[from + 1]!.t <= start) from++
    const a = held[from]!
    const b = held[from + 1]!
    const joules = a.joules + ((b.joules - a.joules) * Math.max(0, start - a.t)) / (b.t - a.t)
    best = Math.max(best, (end.joules - joules) / 60)
  }
  return best === 0
    ? null
    : { bestMinuteWatts: Math.round(best), ftp: Math.round(best * ramp.ftpShare) }
}
