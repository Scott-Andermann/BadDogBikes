import type { RaceTrackId } from '../race/protocol'
import { layoutRevision } from '../route/ghost'
import { raceCourses } from './raceCourse'

export type BestLap = {
  seconds: number
  /** Where the lap began, on the scale of rideSeconds and courseMeters. */
  startSeconds: number
  startMeters: number
  lapMeters: number
  solo: boolean
  road: string
}

/** Changes whenever the road does, so laps on different roads are never compared. Null when the course no longer exists. */
export function roadOf(course: RaceTrackId): string | null {
  const known = raceCourses.find((c) => c.id === course)
  if (!known) return null
  // A Region track's Races are flat.
  return known.route ? layoutRevision(known.route) : `flat-${known.lapMeters}`
}

export function bestLapOf({
  lapTimes,
  lapMeters,
  solo,
  road,
  runUp,
}: {
  lapTimes: readonly number[]
  lapMeters: number
  solo: boolean
  road: string
  /** A Time Trial's run-up lap, which lapTimes leaves out. */
  runUp?: { seconds: number; meters: number }
}): BestLap | null {
  if (!lapTimes.length) return null
  const seconds = Math.min(...lapTimes)
  const lap = lapTimes.indexOf(seconds)
  return {
    seconds,
    startSeconds: lapTimes.slice(0, lap).reduce((sum, time) => sum + time, runUp?.seconds ?? 0),
    startMeters: (runUp?.meters ?? 0) + lap * lapMeters,
    lapMeters,
    solo,
    road,
  }
}
