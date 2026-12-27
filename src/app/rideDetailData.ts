// The rows behind the summaries' tables, marks and power curve, apart from the views so they can be tested.
import { averageOf, peakSeconds, type Peaks, type PeakSeconds } from '../core/ride-metrics'
import type { RaceTrackId } from '../race/protocol'
import { roadOf } from './bestLap'
import { climbsOf, type ClimbTime } from './climbs'
import { onTrainer, recentBestsKnown, withinNinetyDays } from './milestones'
import { raceCourses } from './raceCourse'
import type { RideChart } from './rideChart'
import type { RideEntry } from './rideHistory'

export type SplitRow = {
  label: string
  planWatts: number | null
  seconds: number
  averageWatts: number | null
  averageHeartRate: number | null
  place: number | null
}

/** Where each Challenge starts and ends. A Forfeited one has no closing moment, so it runs to the end of the data. */
export function challengeSpans({ rows, moments }: RideChart): { from: number; to: number }[] {
  const end = rows.length - 1
  return moments.flatMap(({ kind, t }, i) => {
    if (kind !== 'challenge' || t >= end) return []
    const close = moments.slice(i + 1).find((m) => m.kind === 'recovery' || m.kind === 'challenge')
    return [{ from: t, to: Math.min(close?.t ?? end, end) }]
  })
}

export const challengeRows = (chart: RideChart): SplitRow[] =>
  challengeSpans(chart).map(({ from, to }, i) => {
    // The row of the moment itself is still the phase before.
    const inside = chart.rows.slice(from + 1, to + 1)
    return {
      label: String(i + 1),
      planWatts: inside.find((row) => row.targetWatts !== undefined)?.targetWatts ?? null,
      seconds: to - from,
      averageWatts: averageOf(inside, 'watts'),
      averageHeartRate: averageOf(inside, 'heartRateBpm'),
      place: null,
    }
  })

/** For a Ride whose laps are known only by their times. */
export const noChart: RideChart = { rideId: 0, rows: [], moments: [] }

/** One row a lap. `runUpSeconds` is a Time Trial's way to the first line, which `lapTimes` leaves out. */
export function lapRows(
  { rows }: RideChart,
  lapTimes: readonly number[],
  runUpSeconds = 0,
): SplitRow[] {
  let from = runUpSeconds
  return lapTimes.map((seconds, i) => {
    const to = from + seconds
    // Laps are on the Ride or Race clock, which a warm-up isn't on.
    const inside = rows.filter(
      ({ rideSeconds }) => rideSeconds !== undefined && rideSeconds > from && rideSeconds <= to,
    )
    from = to
    return {
      label: String(i + 1),
      planWatts: null,
      seconds,
      averageWatts: averageOf(inside, 'watts'),
      averageHeartRate: averageOf(inside, 'heartRateBpm'),
      place: inside.at(-1)?.place ?? null,
    }
  })
}

const attackShare = 1.3
const leastAttackSeconds = 10
const sprintSeconds = 30

/** The rider's own hard moves in a Race: 10 s or more at 130% of FTP or above, outside the last 30 s. */
export function riderAttacks({ rows }: RideChart, ftp: number): { t: number }[] {
  const found: { t: number }[] = []
  let length = 0
  for (const { t, watts, rideSeconds, broken } of rows.slice(0, -sprintSeconds)) {
    if (broken) length = 0
    const hard = rideSeconds !== undefined && watts !== null && watts >= attackShare * ftp
    length = hard ? length + 1 : 0
    if (length === leastAttackSeconds) found.push({ t: t - leastAttackSeconds + 1 })
  }
  return found
}

/** Seconds behind the winner, as the result has it. A chart's last second can be just short of the line. Null if it isn't known. */
export function finishGap({ place, summary }: Extract<RideEntry, { kind: 'race' }>): number | null {
  if (place === 1) return 0
  const standings = summary?.race.standings
  const [first, me] = [standings?.[0]?.seconds, standings?.find(({ you }) => you)?.seconds]
  return typeof first === 'number' && typeof me === 'number' ? me - first : null
}

/** Each climb with its slope and the best earlier time up it. A climb the road no longer has is left out. */
export function climbRows(
  entry: RideEntry,
  past: readonly RideEntry[],
): (ClimbTime & { slope: number; best: number | null })[] {
  if (entry.kind !== 'route' || !entry.climbs) return []
  const layout = raceCourses.find((course) => course.id === entry.routeId)?.route
  if (!layout) return []
  // A quit Ride saved no road, so it is taken to be today's.
  const road = entry.bestLap?.road ?? roadOf(entry.routeId as RaceTrackId)
  const same = past.filter(
    (ride) =>
      ride.kind === 'route' &&
      ride.routeId === entry.routeId &&
      ride.bestLap?.road === road &&
      ride.finishedAtMs < entry.finishedAtMs,
  )
  const slopes = climbsOf(layout)
  return entry.climbs.flatMap((climb) => {
    const isIt = (other: { startMeters: number; endMeters: number }) =>
      other.startMeters === climb.startMeters && other.endMeters === climb.endMeters
    const slope = slopes.find(isIt)?.slope
    if (slope === undefined) return []
    const times = same.flatMap(
      (ride) => ride.climbs?.filter(isIt).map(({ seconds }) => seconds) ?? [],
    )
    return [{ ...climb, slope, best: times.length ? Math.min(...times) : null }]
  })
}

const riddenBefore = (past: readonly RideEntry[], finishedAtMs: number) =>
  past.filter((ride) => onTrainer(ride) && ride.finishedAtMs < finishedAtMs)

/** The best power at each duration in the 90 days before a Ride. */
export function bestCurve(past: readonly RideEntry[], finishedAtMs: number): Peaks {
  const best: Peaks = {}
  for (const ride of withinNinetyDays(riddenBefore(past, finishedAtMs), finishedAtMs)) {
    for (const seconds of peakSeconds) {
      const watts = ride.peaks?.[seconds]
      if (watts !== undefined && watts > (best[seconds] ?? 0)) best[seconds] = watts
    }
  }
  return best
}

/** The duration with the biggest gain on the curve before, to call a new best. Null when Milestones wouldn't claim one either. */
export function curveBest(
  { peaks, finishedAtMs }: RideEntry,
  past: readonly RideEntry[],
): PeakSeconds | null {
  if (!recentBestsKnown(riddenBefore(past, finishedAtMs), finishedAtMs)) return null
  const best = bestCurve(past, finishedAtMs)
  const gain = (seconds: PeakSeconds) => (peaks?.[seconds] ?? 0) / (best[seconds] ?? Infinity)
  const [top] = peakSeconds.filter((seconds) => gain(seconds) > 1).sort((a, b) => gain(b) - gain(a))
  return top ?? null
}
