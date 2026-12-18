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

export function judgeCompliance({
  samples,
  challengeStartMs,
  targetChangeTimesMs,
}: ComplianceInput): ComplianceResult {
  let eligible = 0
  let inBand = 0
  let cadenceCollapsed = false
  for (const { timestampMs, powerWatts, targetWatts, cadenceRpm } of samples) {
    if (
      timestampMs < challengeStartMs + thresholds.settleWindowMs ||
      targetChangeTimesMs.some(
        (changeMs) => timestampMs >= changeMs && timestampMs < changeMs + thresholds.settleWindowMs,
      )
    ) {
      continue
    }

    eligible++
    cadenceCollapsed ||= cadenceRpm < thresholds.cadenceFloorRpm
    const lowerWatts = (targetWatts * (100 - thresholds.powerTolerancePercent)) / 100
    const upperWatts = (targetWatts * (100 + thresholds.powerTolerancePercent)) / 100
    if (powerWatts >= lowerWatts && powerWatts <= upperWatts) {
      inBand++
    }
  }

  if (eligible === 0) {
    return { outcome: 'unscored', compliance: null }
  }

  return {
    outcome:
      !cadenceCollapsed && inBand * 100 >= eligible * thresholds.minimumInBandPercent
        ? 'pass'
        : 'loss',
    compliance: inBand / eligible,
  }
}
