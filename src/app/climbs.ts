import type { RideSecond } from '../core/ride-seconds'
import type { RouteLayout } from '../race/routes'

export type Climb = { startMeters: number; endMeters: number; slope: number }
export type ClimbTime = {
  startMeters: number
  endMeters: number
  seconds: number
  averageWatts: number | null
}

const leastMeters = 300
const leastSlope = 0.03
const longestDipMeters = 100
/** A first row this close to the start was recorded just after setting off. */
const setOffMeters = 50
/** Sums of steps are a hair off round numbers. */
const slack = 1e-6

/** The longest climbs of one lap, never overlapping, in road order. */
export function climbsOf({ slopes, stepMeters, lengthMeters }: RouteLayout): Climb[] {
  /** The longest climb within steps `from` to `to`, then whatever the road either side of it holds. */
  const search = (from: number, to: number): Climb[] => {
    let best: { first: number; last: number; slope: number } | undefined
    for (let first = from; first <= to; first++) {
      // A climb starts and ends going up.
      if (slopes[first]! <= 0) continue
      let rise = 0
      let dip = 0
      for (let last = first; last <= to; last++) {
        const slope = slopes[last]!
        rise += slope * stepMeters
        dip = slope > 0 ? 0 : dip + stepMeters
        if (dip > longestDipMeters + slack) break
        const steps = last - first + 1
        const meters = steps * stepMeters
        if (
          slope > 0 &&
          meters >= leastMeters - slack &&
          rise >= leastSlope * meters - slack &&
          (!best || steps > best.last - best.first + 1)
        )
          best = { first, last, slope: rise / meters }
      }
    }
    if (!best) return []
    const climb = {
      startMeters: best.first * stepMeters,
      // The last step can run past the line.
      endMeters: Math.min(lengthMeters, (best.last + 1) * stepMeters),
      slope: best.slope,
    }
    return [...search(from, best.first - 1), climb, ...search(best.last + 1, to)]
  }
  return search(0, slopes.length - 1)
}

type Placed = RideSecond & { rideSeconds: number; courseMeters: number }

/** When the rider first reached `meters`, or null if the rows don't reach either side of it. */
function secondsAt(rows: readonly Placed[], meters: number): number | null {
  const i = rows.findIndex((row) => row.courseMeters >= meters - slack)
  const after = rows[i]
  if (!after) return null
  if (Math.abs(after.courseMeters - meters) <= slack) return after.rideSeconds
  // The clock and the road both start from 0, ahead of the first row.
  const before =
    rows[i - 1] ??
    (after.courseMeters <= setOffMeters ? { courseMeters: 0, rideSeconds: 0 } : undefined)
  if (!before) return null
  const share = (meters - before.courseMeters) / (after.courseMeters - before.courseMeters)
  return before.rideSeconds + (after.rideSeconds - before.rideSeconds) * share
}

/** The fastest time up each climb over every lap. A climb not ridden to its top is left out. */
export function climbTimes(
  layout: RouteLayout,
  rows: readonly RideSecond[],
  /** Where and when the Ride ended: the last row is usually a little short of it. */
  finish?: { rideSeconds: number; courseMeters: number },
): ClimbTime[] {
  // A Race's warm-up is nowhere on the course.
  const placed = rows.filter(
    (row): row is Placed => row.rideSeconds !== undefined && row.courseMeters !== undefined,
  )
  let end = placed.at(-1)?.courseMeters ?? 0
  if (finish && finish.courseMeters > end) {
    // No reading was taken there, so it has no watts.
    placed.push({ ...finish, t: placed.length, watts: null, cadenceRpm: null, heartRateBpm: null })
    end = finish.courseMeters
  }
  return climbsOf(layout).flatMap(({ startMeters, endMeters }) => {
    let best: ClimbTime | undefined
    for (let line = 0; line + endMeters <= end + slack; line += layout.lengthMeters) {
      const bottom = secondsAt(placed, line + startMeters)
      const top = secondsAt(placed, line + endMeters)
      if (bottom === null || top === null || (best && top - bottom >= best.seconds)) continue
      const watts = placed.flatMap((row) =>
        row.watts !== null &&
        row.courseMeters >= line + startMeters &&
        row.courseMeters <= line + endMeters
          ? [row.watts]
          : [],
      )
      best = {
        startMeters,
        endMeters,
        seconds: top - bottom,
        averageWatts: watts.length
          ? watts.reduce((sum, value) => sum + value, 0) / watts.length
          : null,
      }
    }
    return best ? [best] : []
  })
}
