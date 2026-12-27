import type { RaceTrackId } from '../race/protocol'
import { riddenMeters } from '../race/routes'
import { layoutRevision } from '../route/ghost'
import { raceCourses } from './raceCourse'
import type { RideChart } from './rideChart'
import type { RideEntry, SavedRide } from './rideHistory'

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

type CourseRide = Extract<RideEntry, { kind: 'race' | 'route' }>

const courseOf = (ride: CourseRide): RaceTrackId =>
  ride.kind === 'race' ? ride.course : (ride.routeId as RaceTrackId)

/** The laps a Ride completed, from what its entry holds. A Time Trial's run-up is not one of them. */
export function lapTimesOf(ride: CourseRide): readonly number[] {
  if (ride.kind === 'race')
    return ride.summary?.race.lapTimes ?? (ride.laps === 1 && ride.finished ? [ride.seconds] : [])
  return (
    ride.summary?.end.result.lapTimes ??
    (ride.laps === 1 && ride.finishSeconds !== null ? [ride.finishSeconds] : [])
  )
}

/** For an entry without a best lap: an old one, or a quit Ride. Null unless its laps were today's length. */
function lapFromEntry(ride: CourseRide, road: string): BestLap | null {
  const lapTimes = lapTimesOf(ride)
  const result = ride.kind === 'route' ? ride.summary?.end.result : undefined
  const lapMeters =
    ride.kind === 'race' ? ride.summary?.race.lapMeters : result && result.lengthMeters / ride.laps
  const today = raceCourses.find((c) => c.id === courseOf(ride))!.lapMeters
  if (lapMeters === undefined || !(Math.abs(lapMeters - today) <= 1)) return null
  if (!lapTimes.every((seconds) => Number.isFinite(seconds) && seconds > 0)) return null
  const runUp = result?.runUpSeconds
  return bestLapOf({
    lapTimes,
    lapMeters,
    solo: ride.kind === 'route',
    road,
    ...(runUp !== undefined && { runUp: { seconds: runUp, meters: lapMeters } }),
  })
}

const finished = (ride: CourseRide): boolean =>
  ride.kind === 'race'
    ? ride.finished
    : ride.finishSeconds !== null || !!ride.summary?.end.result.timeTrial?.finished

export type CourseLap = { ride: RideEntry; seconds: number; solo: boolean; lap: BestLap | null }

/** The one rule for a best lap: finished, on a trainer, and on the road as it is now. */
export function fastestLap(
  rides: readonly RideEntry[],
  course: RaceTrackId,
  only?: { solo: true },
): CourseLap | null {
  const road = roadOf(course)
  if (!road) return null
  let best: CourseLap | null = null
  for (const ride of rides) {
    if (ride.kind !== 'race' && ride.kind !== 'route') continue
    if (courseOf(ride) !== course || !finished(ride)) continue
    // Pad watts are made up.
    if (typeof ride.trainerActiveSeconds !== 'number') continue
    const lap: BestLap | null = ride.bestLap ?? lapFromEntry(ride, road)
    if (!lap || lap.road !== road || (only && !lap.solo)) continue
    if (
      best &&
      (lap.seconds > best.seconds ||
        (lap.seconds === best.seconds && ride.finishedAtMs > best.ride.finishedAtMs))
    )
      continue
    // An old entry's lap was never traced, so there is no chart to look for.
    best = { ride, seconds: lap.seconds, solo: lap.solo, lap: ride.bestLap ?? null }
  }
  return best
}

/** Hundredths, as a lap time is shown. */
const shown = (seconds: number) => Math.round(seconds * 100)

export type LapOutcome = 'record' | 'uncounted' | 'level' | 'slower'

/** How a Ride's lap stands against the best before it. A Ride that can't hold a best lap sets no record. */
export function lapOutcome(entry: RideEntry, seconds: number, best: number): LapOutcome {
  if (shown(seconds) === shown(best)) return 'level'
  if (seconds > best) return 'slower'
  const course = entry.kind === 'race' || entry.kind === 'route' ? courseOf(entry) : null
  return course && fastestLap([entry], course) ? 'record' : 'uncounted'
}

/** The difference between two lap times as they are shown, so it always adds up. */
export const lapsApart = (a: number, b: number): string =>
  (Math.abs(shown(a) - shown(b)) / 100).toFixed(2)

type Point = {
  t: number
  meters: number
  watts: number | null
  heartRateBpm: number | null
  elevationMeters: number | null
}
export type LapTrace = { seconds: number; lapMeters: number; points: Point[] }

/** A recording may miss a few seconds at either end of a lap, but no more. */
const maxMissingSeconds = 5

/** Cuts samples, timed from the start of the lap, to the lap itself. Null if they don't reach both ends. */
function traceOf(samples: readonly Point[], seconds: number, lapMeters: number): LapTrace | null {
  const inside: Point[] = []
  for (const point of samples) {
    const last = inside.at(-1)
    // A dropout repeats the row before it, which would stop the clock.
    if (
      point.t > (last?.t ?? 0) &&
      point.t < seconds &&
      point.meters >= (last?.meters ?? 0) &&
      point.meters <= lapMeters
    )
      inside.push(point)
  }
  const first = inside[0]
  const last = inside.at(-1)
  if (!first || !last || first.t > maxMissingSeconds || seconds - last.t > maxMissingSeconds)
    return null
  // The ends are known exactly, but nothing was measured there.
  const end = (t: number, meters: number, near: Point): Point => ({
    t,
    meters,
    watts: null,
    heartRateBpm: null,
    elevationMeters: near.elevationMeters,
  })
  return {
    seconds,
    lapMeters,
    points: [end(0, 0, first), ...inside, end(seconds, lapMeters, last)],
  }
}

export function lapTrace(chart: RideChart, lap: BestLap): LapTrace | null {
  const samples = chart.rows.flatMap((row) =>
    row.rideSeconds === undefined || row.courseMeters === undefined
      ? []
      : [
          {
            t: row.rideSeconds - lap.startSeconds,
            // A grid slot is behind the start line, so the first lap begins below 0.
            meters: Math.max(0, row.courseMeters - lap.startMeters),
            watts: row.watts,
            heartRateBpm: row.heartRateBpm,
            elevationMeters: row.elevationMeters ?? null,
          },
        ],
  )
  return traceOf(samples, lap.seconds, lap.lapMeters)
}

/** Straight lines between pairs whose first number never falls. */
function interpolate(pairs: readonly (readonly [number, number])[], x: number): number {
  const i = pairs.findIndex(([at]) => at >= x)
  if (i <= 0) return (i === 0 ? pairs[0]! : pairs.at(-1)!)[1]
  const [x0, y0] = pairs[i - 1]!
  const [x1, y1] = pairs[i]!
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
}

const average = (values: readonly (number | null)[]): number | null => {
  const read = values.filter((value) => value !== null)
  return read.length ? read.reduce((sum, value) => sum + value, 0) / read.length : null
}

export type Stretch = {
  fromMeters: number
  toMeters: number
  seconds: number
  watts: [now: number | null, best: number | null]
  road: 'climb' | 'descent' | 'flat'
}
export type LapComparison = {
  gaps: { meters: number; seconds: number }[]
  gained: Stretch | null
  lost: Stretch | null
}

const steps = 100
const stretchSteps = 20
const minStretchSeconds = 0.2
const hillSlope = 0.02
/** Keeps a change or slope that is exactly on its limit from falling under it by rounding. */
const rounding = 1e-9

/** Positive seconds: this lap is ahead. */
export function compareLaps(now: LapTrace, best: LapTrace): LapComparison {
  const timeAt = ({ points, lapMeters, seconds }: LapTrace, share: number) =>
    share === 1
      ? seconds
      : interpolate(
          points.map((p) => [p.meters, p.t] as const),
          share * lapMeters,
        )
  const gaps = Array.from({ length: steps + 1 }, (_, i) => ({
    meters: (now.lapMeters * i) / steps,
    seconds: timeAt(best, i / steps) - timeAt(now, i / steps),
  }))

  const wattsBetween = ({ points, lapMeters }: LapTrace, from: number, to: number) =>
    average(
      points
        .filter((p) => p.meters > from * lapMeters && p.meters <= to * lapMeters)
        .map((p) => p.watts),
    )
  const roadBetween = (from: number, to: number): Stretch['road'] => {
    for (const { points, lapMeters } of [now, best]) {
      const heights = points.flatMap((p) =>
        p.elevationMeters === null ? [] : [[p.meters, p.elevationMeters] as const],
      )
      if (!heights.length) continue
      const slope =
        (interpolate(heights, to * lapMeters) - interpolate(heights, from * lapMeters)) /
        ((to - from) * lapMeters)
      if (Math.abs(slope) < hillSlope - rounding) return 'flat'
      return slope > 0 ? 'climb' : 'descent'
    }
    return 'flat'
  }

  /** The stretch with the biggest change one way: 1 for time gained, -1 for time lost. It keeps off the road of `other`. */
  const stretch = (way: 1 | -1, other?: Stretch | null): Stretch | null => {
    let start = -1
    let most = minStretchSeconds - rounding
    for (let i = 0; i + stretchSteps <= steps; i++) {
      if (
        other &&
        gaps[i]!.meters < other.toMeters &&
        gaps[i + stretchSteps]!.meters > other.fromMeters
      )
        continue
      const change = way * (gaps[i + stretchSteps]!.seconds - gaps[i]!.seconds)
      if (change > most + (start < 0 ? 0 : rounding)) {
        start = i
        most = change
      }
    }
    if (start < 0) return null
    const [from, to] = [start / steps, (start + stretchSteps) / steps]
    return {
      fromMeters: gaps[start]!.meters,
      toMeters: gaps[start + stretchSteps]!.meters,
      seconds: way * most,
      watts: [wattsBetween(now, from, to), wattsBetween(best, from, to)],
      road: roadBetween(from, to),
    }
  }

  const gained = stretch(1)
  const lost = stretch(-1)
  // The bigger change keeps its place.
  return gained && lost && -lost.seconds > gained.seconds
    ? { gaps, gained: stretch(1, lost), lost }
    : { gaps, gained, lost: stretch(-1, gained) }
}

type Averages = { averageWatts: number | null; averageHeartRate: number | null }
export type BestLapView = {
  now: Averages & { seconds: number; averageKmh: number }
  best: (CourseLap & Averages) | null
  bestSolo: CourseLap | null // only when best came from a Race and this Ride was solo
  comparison: LapComparison | null
}

type Traced = Averages & { trace: LapTrace | null }
const untraced: Traced = { trace: null, averageWatts: null, averageHeartRate: null }

/** A lap as its chart has it. The averages are of the lap's own rows. */
function tracedIn(chart: RideChart | null, lap: BestLap | null): Traced {
  const trace = chart && lap && lapTrace(chart, lap)
  if (!trace) return untraced
  const rows = chart.rows.filter(
    ({ rideSeconds }) =>
      rideSeconds !== undefined &&
      rideSeconds > lap.startSeconds &&
      rideSeconds <= lap.startSeconds + lap.seconds,
  )
  return {
    trace,
    averageWatts: average(rows.map((row) => row.watts)),
    averageHeartRate: average(rows.map((row) => row.heartRateBpm)),
  }
}

/** The Ghost a Ride set out against, if it is the lap that took `seconds`. It has no heart rate or hills. */
function tracedByGhost(
  ghost: RideChart['ghostBefore'],
  seconds: number,
  lapMeters: number,
): Traced {
  if (!ghost || !(Math.abs(ghost.seconds - seconds) <= 0.05)) return untraced
  const samples = ghost.points.map(({ t, meters, watts }) => ({
    t,
    meters,
    watts,
    heartRateBpm: null,
    elevationMeters: null,
  }))
  const trace = traceOf(samples, seconds, lapMeters)
  if (!trace) return untraced
  return {
    trace,
    averageWatts: average(trace.points.map((p) => p.watts)),
    averageHeartRate: null,
  }
}

/** This Ride's best lap against the best before it. Null when there is no lap to show. */
export async function bestLapView(
  { entry, chart, past }: SavedRide,
  load: (rideId: number) => Promise<RideChart | null>,
): Promise<BestLapView | null> {
  if (entry.kind !== 'race' && entry.kind !== 'route') return null
  if (typeof entry.trainerActiveSeconds !== 'number') return null
  const course = courseOf(entry)
  const road = roadOf(course)
  if (!road) return null
  // Not knowing the past is not the same as a first time here.
  if (!past) return null
  // A quit Ride saved no best lap, but the laps it completed still compare.
  const lap = entry.bestLap ?? lapFromEntry(entry, road)
  if (!lap || lap.road !== road) return null

  const earlier = past.filter((ride) => ride.finishedAtMs < entry.finishedAtMs)
  const best = fastestLap(earlier, course)
  const bestSolo =
    lap.solo && best && !best.solo ? fastestLap(earlier, course, { solo: true }) : null
  const own = tracedIn(chart, lap)

  let other = untraced
  if (best) {
    if (best.lap) other = tracedIn(await load(best.ride.id).catch(() => null), best.lap)
    // The Ghost keeps the best solo lap, so it can stand in for a chart that is missing.
    if (!other.trace && best.solo)
      other = tracedByGhost(chart?.ghostBefore, best.seconds, lap.lapMeters)
  }

  return {
    now: {
      seconds: lap.seconds,
      averageWatts: own.averageWatts,
      averageHeartRate: own.averageHeartRate,
      // The speed ridden, which is less than the road's on a fast track.
      averageKmh:
        (riddenMeters(raceCourses.find((c) => c.id === course)!.route, lap.lapMeters) /
          lap.seconds) *
        3.6,
    },
    best: best && {
      ...best,
      averageWatts: other.averageWatts,
      averageHeartRate: other.averageHeartRate,
    },
    bestSolo,
    comparison: own.trace && other.trace ? compareLaps(own.trace, other.trace) : null,
  }
}
