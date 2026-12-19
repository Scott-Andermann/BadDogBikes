const MINUTE_MS = 60_000

const DEPTH_STEP_PERCENT = 1
const ENDURANCE_ZONE_PERCENT = { min: 56, max: 75 }
const ENDURANCE_DRILL = { everyChallenges: 2, durationMs: 30_000 }

const SUPPORT_TARGET_PERCENT = { warmUp: 55, recovery: 50, coolDown: 45 }

const PLAN_TUNING = {
  endurance: {
    challengesByMinutes: { 45: 3, 60: 4, 90: 5, 120: 6 },
    warmUpMinutes: 5,
    coolDownMinutes: 5,
    recoveryMinutes: 1,
    challengePercent: { start: 65, cap: 71 },
  },
  threshold: {
    challengesByMinutes: { 30: 2, 45: 3, 60: 4, 75: 5 },
    warmUpMinutes: 6,
    coolDownMinutes: 4,
    recoveryMinutes: 3,
    challengePercent: { start: 95, cap: 102 },
  },
  vo2Max: {
    challengesByMinutes: { 30: 4, 45: 6, 60: 8, 75: 10 },
    warmUpMinutes: 6,
    coolDownMinutes: 4,
    recoveryMinutes: 2,
    challengePercent: { start: 108, cap: 115 },
  },
} satisfies Record<
  string,
  {
    challengesByMinutes: Partial<Record<number, number>>
    warmUpMinutes: number
    coolDownMinutes: number
    recoveryMinutes: number
    challengePercent: { start: number; cap: number }
  }
>

export type LevelType = keyof typeof PLAN_TUNING

export type PlanInput = {
  levelType: LevelType
  durationMinutes: number
  depth: number
  ftpWatts: number
}

export type PlanPhase = {
  kind: 'warmUp' | 'challenge' | 'recovery' | 'coolDown'
  durationMs: number
  targetWatts: number
}

export type DrillMarker = {
  phaseIndex: number
  offsetMs: number
  durationMs: number
}

export type Plan = {
  phases: readonly PlanPhase[]
  drills: readonly DrillMarker[]
  ftpWatts?: number
}

export function buildPlan({ levelType, durationMinutes, depth, ftpWatts }: PlanInput): Plan {
  const tuning = PLAN_TUNING[levelType]
  const counts: Partial<Record<number, number>> | undefined = tuning?.challengesByMinutes
  const challengeCount = counts?.[durationMinutes]
  if (typeof challengeCount !== 'number') {
    throw new RangeError('Unsupported Level Type or Plan duration')
  }
  if (!Number.isSafeInteger(depth) || depth < 1) {
    throw new RangeError('Depth must be a positive integer')
  }
  if (!Number.isFinite(ftpWatts) || ftpWatts <= 0) {
    throw new RangeError('FTP must be positive and finite')
  }

  const warmUpMs = tuning.warmUpMinutes * MINUTE_MS
  const coolDownMs = tuning.coolDownMinutes * MINUTE_MS
  const recoveryMs = tuning.recoveryMinutes * MINUTE_MS
  const totalChallengeMs =
    durationMinutes * MINUTE_MS - warmUpMs - coolDownMs - (challengeCount - 1) * recoveryMs
  const challengeMs = Math.floor(totalChallengeMs / challengeCount)
  const remainderMs = totalChallengeMs % challengeCount
  const ftpPerPercent = ftpWatts / 100
  const watts = (percent: number) => Math.round(ftpPerPercent * percent)
  const { start, cap } = tuning.challengePercent
  const warmUpWatts = watts(SUPPORT_TARGET_PERCENT.warmUp)
  const coolDownWatts = watts(SUPPORT_TARGET_PERCENT.coolDown)
  if (coolDownWatts < 1 || !Number.isSafeInteger(watts(cap))) {
    throw new RangeError('FTP must produce positive, safe whole-watt targets')
  }

  let minChallengeWatts = watts(start)
  let maxChallengeWatts = watts(cap)
  if (levelType === 'endurance') {
    const minWatts = Math.ceil(ftpPerPercent * ENDURANCE_ZONE_PERCENT.min)
    const maxWatts = Math.floor(ftpPerPercent * ENDURANCE_ZONE_PERCENT.max)
    if (minWatts > maxWatts) {
      throw new RangeError('FTP must allow a whole-watt Endurance target in zone 2')
    }
    minChallengeWatts = Math.max(minWatts, Math.min(minChallengeWatts, maxWatts))
    maxChallengeWatts = Math.min(maxChallengeWatts, maxWatts)
  }
  // Depth 1 has the easiest Challenge, and warm-up has the highest support target.
  if (minChallengeWatts <= warmUpWatts) {
    throw new RangeError(
      'FTP must produce a higher whole-watt Challenge target than support targets',
    )
  }
  const challengeWatts = Math.max(
    minChallengeWatts,
    Math.min(watts(Math.min(start + (depth - 1) * DEPTH_STEP_PERCENT, cap)), maxChallengeWatts),
  )
  const drills: DrillMarker[] = []
  const phases: PlanPhase[] = [{ kind: 'warmUp', durationMs: warmUpMs, targetWatts: warmUpWatts }]
  for (let index = 0; index < challengeCount; index += 1) {
    if (index > 0) {
      phases.push({
        kind: 'recovery',
        durationMs: recoveryMs,
        targetWatts: watts(SUPPORT_TARGET_PERCENT.recovery),
      })
    }
    const durationMs = challengeMs + Number(index < remainderMs)
    if (levelType === 'endurance' && index % ENDURANCE_DRILL.everyChallenges === 0) {
      drills.push({
        phaseIndex: phases.length,
        offsetMs: Math.floor((durationMs - ENDURANCE_DRILL.durationMs) / 2),
        durationMs: ENDURANCE_DRILL.durationMs,
      })
    }
    phases.push({
      kind: 'challenge',
      durationMs,
      targetWatts: challengeWatts,
    })
  }
  phases.push({
    kind: 'coolDown',
    durationMs: coolDownMs,
    targetWatts: coolDownWatts,
  })
  return { phases, drills, ftpWatts }
}
