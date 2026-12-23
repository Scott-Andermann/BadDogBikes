// How strong the NPCs are. It is settled before the start and never changes during a Race.
export const difficultyTuning = {
  least: 1,
  most: 10,
  /** The NPCs' own FTP, unchanged. */
  initial: 4,
  /** Share of NPC FTP one level is worth. */
  step: 0.025,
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

/** What an NPC's FTP is multiplied by. */
export const npcStrength = (level: number, minutes: number): number =>
  (1 + difficultyTuning.step * (level - difficultyTuning.initial)) * (1 + lengthBoost(minutes))
