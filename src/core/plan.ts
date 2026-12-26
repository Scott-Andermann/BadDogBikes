import { seededRandom } from './random'

const MINUTE_MS = 60_000

const DEPTH_STEP_PERCENT = 1
const ENDURANCE_ZONE_PERCENT = { min: 56, max: 75 }
const ENDURANCE_DRILL = { everyChallenges: 2, durationMs: 30_000 }

const SUPPORT_TARGET_PERCENT = { warmUp: 55, recovery: 50, coolDown: 45 }

/** How much longer the easiest Challenge is than an average one, and the hardest shorter. */
const LENGTH_SWING = 0.4

const PLAN_TUNING = {
  endurance: {
    challengesByMinutes: { 45: 3, 60: 4, 90: 5, 120: 6 },
    warmUpMinutes: 5,
    coolDownMinutes: 5,
    recoveryMinutes: 1,
    challengePercent: { start: 65, cap: 71 },
    swingPercent: 3,
  },
  threshold: {
    challengesByMinutes: { 30: 2, 45: 3, 60: 4, 75: 5 },
    warmUpMinutes: 6,
    coolDownMinutes: 4,
    recoveryMinutes: 3,
    challengePercent: { start: 95, cap: 102 },
    swingPercent: 5,
  },
  vo2Max: {
    challengesByMinutes: { 30: 4, 45: 6, 60: 8, 75: 10 },
    warmUpMinutes: 6,
    coolDownMinutes: 4,
    recoveryMinutes: 2,
    challengePercent: { start: 108, cap: 115 },
    swingPercent: 7,
  },
} satisfies Record<
  string,
  {
    challengesByMinutes: Partial<Record<number, number>>
    warmUpMinutes: number
    coolDownMinutes: number
    recoveryMinutes: number
    challengePercent: { start: number; cap: number }
    swingPercent: number
  }
>

export type LevelType = keyof typeof PLAN_TUNING

export type PlanInput = {
  levelType: LevelType
  durationMinutes: number
  depth: number
  ftpWatts: number
  /** Picks the Workout Shape, and the order of a Mixed one. */
  seed: number
}

export type WorkoutShape = 'pyramid' | 'ladder' | 'mixed'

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
  shape?: WorkoutShape
}

/** How hard each Challenge is, from -1 (easiest) to 1 (hardest). */
function shapeLevels(shape: WorkoutShape, count: number, seed: number): number[] {
  const ladder = Array.from({ length: count }, (_, i) => -1 + (2 * i) / (count - 1))
  if (shape === 'ladder') return ladder
  if (shape === 'pyramid') {
    const fromMiddle = ladder.map((level) => -Math.abs(level))
    const lowest = Math.min(...fromMiddle)
    const range = Math.max(...fromMiddle) - lowest
    return fromMiddle.map((level) => (2 * (level - lowest)) / range - 1)
  }
  const random = seededRandom(JSON.stringify(['mixed', seed]))
  const mixed = [...ladder]
  for (let i = mixed.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!]
  }
  // A shuffle that lands in order would just be a Ladder.
  return mixed.every((level, i) => level === ladder[i]) ? mixed.reverse() : mixed
}

export function buildPlan({ levelType, durationMinutes, depth, ftpWatts, seed }: PlanInput): Plan {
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
  const ftpPerPercent = ftpWatts / 100
  const watts = (percent: number) => Math.round(ftpPerPercent * percent)
  const { start, cap } = tuning.challengePercent
  const warmUpWatts = watts(SUPPORT_TARGET_PERCENT.warmUp)
  const coolDownWatts = watts(SUPPORT_TARGET_PERCENT.coolDown)
  if (coolDownWatts < 1 || !Number.isSafeInteger(watts(cap))) {
    throw new RangeError('FTP must produce positive, safe whole-watt targets')
  }

  // Only Endurance holds its Challenges inside a zone.
  let zoneMinWatts = 0
  let zoneMaxWatts = Infinity
  if (levelType === 'endurance') {
    zoneMinWatts = Math.ceil(ftpPerPercent * ENDURANCE_ZONE_PERCENT.min)
    zoneMaxWatts = Math.floor(ftpPerPercent * ENDURANCE_ZONE_PERCENT.max)
    if (zoneMinWatts > zoneMaxWatts) {
      throw new RangeError('FTP must allow a whole-watt Endurance target in zone 2')
    }
  }

  // A Pyramid needs a middle.
  const shapes: readonly WorkoutShape[] =
    challengeCount < 3 ? ['ladder', 'mixed'] : ['pyramid', 'ladder', 'mixed']
  const shape = shapes[seed % shapes.length]!
  const levels = shapeLevels(shape, challengeCount, seed)
  const weights = levels.map((level) => 1 - LENGTH_SWING * level)
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  // Long Challenges are the easy ones, so shift every target to keep the time-weighted average on the Depth's.
  const meanLevel = levels.reduce((sum, level, i) => sum + level * weights[i]!, 0) / totalWeight
  const durations = weights.map((weight) => Math.floor((totalChallengeMs * weight) / totalWeight))
  const spareMs = totalChallengeMs - durations.reduce((sum, ms) => sum + ms, 0)
  const depthPercent = Math.min(start + (depth - 1) * DEPTH_STEP_PERCENT, cap)
  // Near the top of zone 2 the whole shape flattens; clamping only the hard Challenges would lose work.
  const swing =
    levelType === 'endurance'
      ? Math.min(
          tuning.swingPercent,
          (ENDURANCE_ZONE_PERCENT.max - depthPercent) / (Math.max(...levels) - meanLevel),
        )
      : tuning.swingPercent
  const challengeWatts = levels.map((level) => {
    const target = watts(depthPercent + swing * (level - meanLevel))
    return Math.max(zoneMinWatts, Math.min(target, zoneMaxWatts))
  })
  if (Math.min(...challengeWatts) <= warmUpWatts) {
    throw new RangeError(
      'FTP must produce a higher whole-watt Challenge target than support targets',
    )
  }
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
    const durationMs = durations[index]! + Number(index < spareMs)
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
      targetWatts: challengeWatts[index]!,
    })
  }
  phases.push({
    kind: 'coolDown',
    durationMs: coolDownMs,
    targetWatts: coolDownWatts,
  })
  return { phases, drills, ftpWatts, shape }
}
