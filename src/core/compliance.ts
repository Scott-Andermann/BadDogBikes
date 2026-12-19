/** ADR 0004: the Plan is a floor, so riding harder never costs the Pass. No Upgrade can change these. */
export const complianceRules = {
  /** Power may fall this far below the Plan and still be on target. */
  tolerance: 0.1,
  /** Share of the judged samples that must be on target. */
  passShare: 0.8,
  cadenceFloorRpm: 60,
  /** Left out after the trainer changes mode, while it reaches the new load. */
  settleMs: 2000,
  /** A connected trainer that says nothing for this long has fallen silent. */
  silentMs: 3000,
  /** With a larger share of the Challenge silent than this, nobody can say whether it was a Pass. */
  maxSilentShare: 0.2,
} as const

type Window = { readonly startMs: number; readonly endMs: number }

export interface ComplianceInput {
  /** Only telemetry from the ridden part of the Challenge, in order. */
  readonly samples: readonly {
    readonly timestampMs: number
    readonly powerWatts: number
    readonly cadenceRpm: number
  }[]
  readonly floorWatts: number
  /** Times that are not judged: start inclusive, end exclusive. */
  readonly excluded: readonly Window[]
  /** The part of the Challenge ridden so far. */
  readonly startMs: number
  readonly endMs: number
}

export type ComplianceResult =
  | { readonly outcome: 'pass' | 'loss'; readonly compliance: number }
  | { readonly outcome: 'unscored'; readonly compliance: null }

/** How much of a stretch is judged. Excluded windows may overlap. */
function judgedMs(startMs: number, endMs: number, excluded: readonly Window[]) {
  let total = 0
  let fromMs = startMs
  for (const window of [...excluded].sort((a, b) => a.startMs - b.startMs)) {
    total += Math.max(0, Math.min(window.startMs, endMs) - fromMs)
    fromMs = Math.max(fromMs, window.endMs)
  }
  return total + Math.max(0, endMs - fromMs)
}

export function judgeCompliance({
  samples,
  floorWatts,
  excluded,
  startMs: challengeStartMs,
  endMs: challengeEndMs,
}: ComplianceInput): ComplianceResult {
  const { tolerance, passShare, cadenceFloorRpm, silentMs, maxSilentShare } = complianceRules
  let heardMs = challengeStartMs
  let quietMs = 0
  const listen = (nowMs: number) => {
    if (nowMs - heardMs > silentMs) quietMs += judgedMs(heardMs + silentMs, nowMs, excluded)
    heardMs = nowMs
  }
  let judged = 0
  let onTarget = 0
  for (const { timestampMs, powerWatts, cadenceRpm } of samples) {
    listen(timestampMs)
    if (excluded.some(({ startMs, endMs }) => timestampMs >= startMs && timestampMs < endMs)) {
      continue
    }
    judged++
    if (powerWatts >= floorWatts * (1 - tolerance) && cadenceRpm >= cadenceFloorRpm) onTarget++
  }
  listen(challengeEndMs)
  const tooQuiet = quietMs > judgedMs(challengeStartMs, challengeEndMs, excluded) * maxSilentShare
  if (judged === 0 || tooQuiet) return { outcome: 'unscored', compliance: null }
  const compliance = onTarget / judged
  return { outcome: compliance >= passShare ? 'pass' : 'loss', compliance }
}
