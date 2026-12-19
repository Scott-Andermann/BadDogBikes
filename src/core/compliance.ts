/** ADR 0004: the Plan is a floor, so riding harder never costs the Pass. No Upgrade can change these. */
export const complianceRules = {
  /** Power may fall this far below the Plan and still be on target. */
  tolerance: 0.1,
  /** Share of the judged samples that must be on target. */
  passShare: 0.8,
  cadenceFloorRpm: 60,
  /** Left out after the trainer changes mode, while it reaches the new load. */
  settleMs: 2000,
} as const

export interface ComplianceInput {
  /** Only telemetry from the ridden part of the Challenge. */
  readonly samples: readonly {
    readonly timestampMs: number
    readonly powerWatts: number
    readonly cadenceRpm: number
  }[]
  readonly floorWatts: number
  /** Times that are not judged: start inclusive, end exclusive. */
  readonly excluded: readonly { readonly startMs: number; readonly endMs: number }[]
}

export type ComplianceResult =
  | { readonly outcome: 'pass' | 'loss'; readonly compliance: number }
  | { readonly outcome: 'unscored'; readonly compliance: null }

export function judgeCompliance({
  samples,
  floorWatts,
  excluded,
}: ComplianceInput): ComplianceResult {
  const { tolerance, passShare, cadenceFloorRpm } = complianceRules
  let judged = 0
  let onTarget = 0
  for (const { timestampMs, powerWatts, cadenceRpm } of samples) {
    if (excluded.some(({ startMs, endMs }) => timestampMs >= startMs && timestampMs < endMs)) {
      continue
    }
    judged++
    if (powerWatts >= floorWatts * (1 - tolerance) && cadenceRpm >= cadenceFloorRpm) onTarget++
  }
  if (judged === 0) return { outcome: 'unscored', compliance: null }
  const compliance = onTarget / judged
  return { outcome: compliance >= passShare ? 'pass' : 'loss', compliance }
}
