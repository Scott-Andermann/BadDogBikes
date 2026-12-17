/**
 * Compliance: how closely the rider's actual power tracked the Plan during a Challenge,
 * with cadence staying above a collapse floor. Decides Pass or loss.
 * See GLOSSARY.md for domain terms.
 */

export type SamplePoint = {
  powerWatts: number
  targetWatts: number
  cadenceRpm: number
}

export type ComplianceResult = {
  pass: boolean
  complianceRatio: number
  collapseDetected: boolean
}

const COMPLIANCE_THRESHOLD = 0.9
const POWER_TOLERANCE_RATIO = 0.95
const CADENCE_COLLAPSE_FLOOR_RPM = 60

export function evaluateCompliance(
  samples: SamplePoint[],
  thresholdRatio = COMPLIANCE_THRESHOLD,
): ComplianceResult {
  if (samples.length === 0) {
    return { pass: false, complianceRatio: 0, collapseDetected: false }
  }

  let onTargetCount = 0
  let collapseDetected = false

  for (const sample of samples) {
    if (sample.cadenceRpm < CADENCE_COLLAPSE_FLOOR_RPM) {
      collapseDetected = true
    }
    if (sample.powerWatts >= sample.targetWatts * POWER_TOLERANCE_RATIO) {
      onTargetCount++
    }
  }

  const complianceRatio = onTargetCount / samples.length
  const pass = !collapseDetected && complianceRatio >= thresholdRatio

  return { pass, complianceRatio, collapseDetected }
}
