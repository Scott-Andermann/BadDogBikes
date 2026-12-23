// How strong the NPCs are. It is settled before the start and never changes during a Race.
export const difficultyTuning = {
  least: 1,
  most: 10,
  /** The NPCs' own FTP, unchanged. */
  initial: 4,
  /** Share of NPC FTP one level is worth. */
  step: 0.025,
  /** Rep follows the lowest level raced for more than this many seconds in total. */
  paySeconds: 30,
  /** The level can't change once the rider has about this many seconds left. */
  lockSeconds: 60,
  /** Extra NPC FTP by the Race's length in minutes: pacing matters less in a short one. */
  lengthBoost: [
    [8, 0.1],
    [20, 0.05],
    [45, 0],
  ],
} as const

export const clampDifficulty = (level: unknown): number =>
  typeof level === 'number' && Number.isFinite(level)
    ? Math.min(difficultyTuning.most, Math.max(difficultyTuning.least, Math.round(level)))
    : difficultyTuning.initial

export function lengthBoost(minutes: number): number {
  const points = difficultyTuning.lengthBoost
  if (minutes <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [from, high] = points[i - 1]!
    const [to, low] = points[i]!
    if (minutes <= to) return high + ((low - high) * (minutes - from)) / (to - from)
  }
  return 0
}

/**
 * The level that sets a Race's Rep: the lowest with more than `paySeconds` raced at it or below, so switching back
 * and forth can't get around it. `seconds` is indexed by level. A Race shorter than that pays for the lowest raced,
 * and one not raced at all for `now`.
 */
export function payLevel(seconds: readonly number[], now: number): number {
  let total = 0
  for (let level = difficultyTuning.least; level <= difficultyTuning.most; level++) {
    total += seconds[level] ?? 0
    // Tenths of a second don't add up exactly.
    if (total > difficultyTuning.paySeconds + 1e-6) return level
  }
  const lowest = seconds.findIndex((s) => s > 0)
  return lowest < 0 ? now : lowest
}

/** What an NPC's FTP is multiplied by. */
export const npcStrength = (level: number, minutes: number): number =>
  (1 + difficultyTuning.step * (level - difficultyTuning.initial)) * (1 + lengthBoost(minutes))
