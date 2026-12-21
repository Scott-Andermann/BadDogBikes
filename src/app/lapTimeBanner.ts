export type LapTimeDisplay = 'all' | 'personalBest' | 'off'

export function visibleLapTime(
  mode: LapTimeDisplay,
  times: readonly number[],
  elapsedMs: number,
  courseBest: number | null | undefined,
): number | undefined {
  const latest = times.at(-1)
  if (latest === undefined || mode === 'off' || elapsedMs >= 5_000) return
  if (mode === 'all') return latest
  // Undefined means the saved record is still unknown. Null means there is no saved lap.
  if (courseBest === undefined || (courseBest !== null && latest >= courseBest)) return
  if (times.slice(0, -1).some((previous) => previous <= latest)) return
  return latest
}
