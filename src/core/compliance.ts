const thresholds = Object.freeze({
  powerTolerancePercent: 5,
  minimumInBandPercent: 85,
  cadenceFloorRpm: 60,
  settleWindowMs: 2000,
})

export interface ComplianceSample {
  readonly timestampMs: number
  readonly powerWatts: number
  readonly cadenceRpm: number
  readonly targetWatts: number
}

export interface ComplianceInput {
  // Supply only telemetry from the ridden portion of the Challenge.
  readonly samples: readonly ComplianceSample[]
  readonly challengeStartMs: number
  readonly targetChangeTimesMs: readonly number[]
}

export type ComplianceResult =
  | { readonly outcome: 'pass' | 'loss'; readonly compliance: number }
  | { readonly outcome: 'unscored'; readonly compliance: null }

interface SurgeEffortWindow {
  readonly endMs: number
  readonly planWatts: number
  readonly maxSampleCoverageMs: number
}

export function judgeCompliance(
  { samples, challengeStartMs, targetChangeTimesMs }: ComplianceInput,
  surge?: SurgeEffortWindow,
): ComplianceResult {
  const eligibleStartMs = challengeStartMs + thresholds.settleWindowMs
  const eligibleSamples = samples.filter(
    ({ timestampMs }) =>
      timestampMs >= eligibleStartMs &&
      !targetChangeTimesMs.some(
        (changeMs) => timestampMs >= changeMs && timestampMs < changeMs + thresholds.settleWindowMs,
      ),
  )
  if (eligibleSamples.length === 0) {
    return { outcome: 'unscored', compliance: null }
  }

  if (surge) eligibleSamples.sort((a, b) => a.timestampMs - b.timestampMs)
  const eligible = surge ? surge.endMs - eligibleStartMs : eligibleSamples.length
  let inBand = 0
  let cadenceCollapsed = false
  for (const [index, sample] of eligibleSamples.entries()) {
    const { timestampMs, powerWatts, targetWatts, cadenceRpm } = sample
    cadenceCollapsed ||= cadenceRpm < thresholds.cadenceFloorRpm
    const lowerWatts = (targetWatts * (100 - thresholds.powerTolerancePercent)) / 100
    const upperWatts = (targetWatts * (100 + thresholds.powerTolerancePercent)) / 100
    if (powerWatts >= lowerWatts && powerWatts <= upperWatts) {
      if (!surge) {
        inBand++
      } else if (powerWatts > surge.planWatts) {
        const nextMs = eligibleSamples[index + 1]?.timestampMs ?? surge.endMs
        inBand += Math.min(nextMs - timestampMs, surge.maxSampleCoverageMs)
      }
    }
  }

  return {
    outcome:
      !cadenceCollapsed && inBand * 100 >= eligible * thresholds.minimumInBandPercent
        ? 'pass'
        : 'loss',
    compliance: inBand / eligible,
  }
}
