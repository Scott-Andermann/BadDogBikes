import { dogOf, type RaceState } from './raceSim'

export function createLapTimer(lapMeters: number, laps: number) {
  const times: number[] = []
  let crossedAt = 0

  return {
    times,
    record(previous: RaceState, next: RaceState) {
      const before = dogOf(previous)
      const after = dogOf(next)
      if (before.finishedAt !== null || after.meters <= before.meters) return

      while (times.length < laps) {
        const line = (times.length + 1) * lapMeters
        const final = times.length + 1 === laps
        if (final ? after.finishedAt === null : after.meters < line) break
        const fraction = (line - before.meters) / (after.meters - before.meters)
        const at = final ? after.finishedAt! : previous.t + (next.t - previous.t) * fraction
        times.push(at - crossedAt)
        crossedAt = at
      }
    },
  }
}
