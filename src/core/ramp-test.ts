// Ramp Test Scorer: pure schedule, failure detection and FTP maths for the Ramp Test.
// The PRD only asks for "a standard ramp protocol (e.g. a fixed fraction of best
// one-minute power)", so the numbers below are our choices.

const STEP_MS = 60_000
const START_WATTS = 100
const STEP_WATTS = 20
// The rider has "failed" when power stays below 85% of the current step target for 10 s.
const FAIL_BELOW_FRACTION = 0.85
const FAIL_SUSTAINED_MS = 10_000
const FTP_FRACTION_OF_BEST_MINUTE = 0.75
const W_PER_KG = 2.5

export type RampSample = { elapsedMs: number; watts: number }

export type RampResult = {
  /** Elapsed time at which the sustained shortfall began (end of the scored ride). */
  failedAtMs: number
  /** Best 60 s average power before failure; null if the rider never completed a minute. */
  bestMinuteWatts: number | null
  ftpWatts: number | null
}

export function estimateFtp(weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new Error('weightKg must be a positive, finite number')
  }
  return Math.round(weightKg * W_PER_KG)
}

export function rampStepTargetWatts(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new Error('elapsedMs must be a non-negative, finite number')
  }
  return START_WATTS + STEP_WATTS * Math.floor(elapsedMs / STEP_MS)
}

/** Start of the first sustained shortfall, or null if the rider is still holding on. */
function findFailureStart(samples: readonly RampSample[]): number | null {
  let shortfallStart: number | null = null
  for (const { elapsedMs, watts } of samples) {
    if (watts < FAIL_BELOW_FRACTION * rampStepTargetWatts(elapsedMs)) {
      shortfallStart ??= elapsedMs
      if (elapsedMs - shortfallStart >= FAIL_SUSTAINED_MS) return shortfallStart
    } else {
      shortfallStart = null
    }
  }
  return null
}

/** Highest mean power over any window of samples spanning a full minute. */
function bestMinuteWatts(samples: readonly RampSample[]): number | null {
  let best: number | null = null
  for (let i = 0; i < samples.length; i++) {
    const start = samples[i]?.elapsedMs ?? 0
    const window = samples.filter((s) => s.elapsedMs >= start && s.elapsedMs < start + STEP_MS)
    const last = window[window.length - 1]
    if (!last || last.elapsedMs - start < STEP_MS - 1_000) continue
    const mean = window.reduce((sum, s) => sum + s.watts, 0) / window.length
    if (best === null || mean > best) best = mean
  }
  return best
}

/** Scores a finished ramp; null while the test is still going (no failure yet). */
export function scoreRampTest(samples: readonly RampSample[]): RampResult | null {
  const failedAtMs = findFailureStart(samples)
  if (failedAtMs === null) return null
  const best = bestMinuteWatts(samples.filter((s) => s.elapsedMs < failedAtMs))
  return {
    failedAtMs,
    bestMinuteWatts: best,
    ftpWatts: best === null ? null : Math.round(best * FTP_FRACTION_OF_BEST_MINUTE),
  }
}

export function resolveFtp(input: {
  currentFtp: number
  proposedFtp: number
  decision: 'accept' | 'reject'
}): number {
  return input.decision === 'accept' ? input.proposedFtp : input.currentFtp
}
