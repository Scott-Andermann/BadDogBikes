// What made a Ride special, worked out once as it is saved and kept as it stood that day.
import { peakSeconds, type PeakSeconds } from '../core/ride-metrics'
import type { RaceTrackId } from '../race/protocol'
import { lapClock } from '../racing/raceDisplay'
import { fastestLap, lapOutcome } from './bestLap'
import { routeBestKey } from './profile'
import { raceCourse } from './raceCourse'
import { recordsFromRides } from './recordsHall'
import type { RideEntry } from './rideHistory'
import { rideTypes } from './ridePlan'
import { formatLaps } from './routeFormat'

export type MilestoneKind =
  | 'bestLap'
  | 'routeBest'
  | 'powerAllTime'
  | 'bossDepth'
  | 'courseWin'
  | 'power90Days'
  | 'longestRide'
  | 'rideCount'
  | 'distance'
  | 'chainGoal'
/** Seconds, watts and meters, or a count. `previous` is what `value` beat, set at `previousAtMs`. */
export type Milestone = {
  kind: MilestoneKind
  value: number
  seconds?: PeakSeconds
  name?: string
  previous?: number
  previousAtMs?: number
}

/** The totals worth marking: these, then every `every`. */
export const rideCountMarks = { first: [10, 25, 50, 100], every: 50 }
export const distanceMarks = { first: [100_000, 250_000, 500_000, 1_000_000], every: 1_000_000 }

/** Three past Rides, so the first Ride doesn't set six records. */
const ridesBeforeRecords = 3
export const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000

/** The highest mark that going from `before` to `after` passes. */
function markPassed(
  { first, every }: typeof rideCountMarks,
  before: number,
  after: number,
): number | null {
  const last = first.at(-1)!
  const mark =
    after >= last + every
      ? Math.floor(after / every) * every
      : first.filter((m) => m <= after).at(-1)
  return mark !== undefined && mark > before ? mark : null
}

/** The first mark past `total`. */
export function nextMark({ first, every }: typeof rideCountMarks, total: number): number {
  return first.find((mark) => mark > total) ?? (Math.floor(total / every) + 1) * every
}

/** Pad watts are made up, so only a Ride on a trainer counts toward records and totals. */
export const onTrainer = (ride: RideEntry) => typeof ride.trainerActiveSeconds === 'number'

/** The Ride with the most of something, the earliest of equals. */
export function mostIn(rides: readonly RideEntry[], of: (ride: RideEntry) => number | undefined) {
  let best: { value: number; atMs: number; ride: RideEntry } | null = null
  for (const ride of rides) {
    const value = of(ride)
    if (value === undefined) continue
    if (!best || value > best.value || (value === best.value && ride.finishedAtMs < best.atMs))
      best = { value, atMs: ride.finishedAtMs, ride }
  }
  return best
}

const beat = (previous: { value: number; atMs: number }) => ({
  previous: previous.value,
  previousAtMs: previous.atMs,
})

/** Whether there are enough Rides with power bests for a new one to mean something. */
export const hasPowerHistory = (rides: readonly RideEntry[]) =>
  rides.filter((ride) => Object.keys(ride.peaks ?? {}).length > 0).length >= ridesBeforeRecords

/** False while a Ride is waiting for its file to be read: it could have beaten anything. */
export const peaksKnown = (rides: readonly RideEntry[]) =>
  !rides.some((ride) => !ride.peaks && ride.fitFile !== null)

export const withinNinetyDays = (rides: readonly RideEntry[], nowMs: number) =>
  rides.filter((ride) => ride.finishedAtMs >= nowMs - ninetyDaysMs)

/** Whether past trainer Rides can say what a 90-day power best is at `nowMs`. Until then, nothing is called a new one. */
export const recentBestsKnown = (ridden: readonly RideEntry[], nowMs: number) =>
  hasPowerHistory(ridden) && peaksKnown(withinNinetyDays(ridden, nowMs))

/** The bests this Ride set, the biggest gain of each kind first. */
function powerBests(entry: RideEntry, past: readonly RideEntry[]) {
  const allTime: Milestone[] = []
  const recent: Milestone[] = []
  if (hasPowerHistory(past)) {
    const lately = withinNinetyDays(past, entry.finishedAtMs)
    const allKnown = peaksKnown(past)
    const latelyKnown = recentBestsKnown(past, entry.finishedAtMs)
    for (const seconds of peakSeconds) {
      const value = entry.peaks?.[seconds]
      if (value === undefined) continue
      const ever = mostIn(past, (ride) => ride.peaks?.[seconds])
      if (allKnown && ever && value > ever.value) {
        allTime.push({ kind: 'powerAllTime', seconds, value, ...beat(ever) })
        continue
      }
      const month = mostIn(lately, (ride) => ride.peaks?.[seconds])
      if (latelyKnown && month && value > month.value)
        recent.push({ kind: 'power90Days', seconds, value, ...beat(month) })
    }
  }
  const gain = (m: Milestone) => m.value / m.previous!
  const byGain = (a: Milestone, b: Milestone) => gain(b) - gain(a)
  return { allTime: allTime.sort(byGain), recent: recent.sort(byGain) }
}

/** `past` is the Rides finished before this one. Listed in the order they are shown. */
export function milestonesOf(entry: RideEntry, past: readonly RideEntry[]): Milestone[] {
  const report = entry.kind === 'ramp' ? entry.summary?.earnings : entry.summary?.report
  const chainGoal: Milestone[] = report?.chainGoalMet
    ? [{ kind: 'chainGoal', value: report.chainAfter }]
    : []
  if (!onTrainer(entry)) return chainGoal
  const ridden = past.filter(onTrainer)
  const found: Milestone[] = []
  const { allTime, recent } = powerBests(entry, ridden)

  if (entry.kind === 'race' || entry.kind === 'route') {
    const course = entry.kind === 'race' ? entry.course : (entry.routeId as RaceTrackId)
    const lap = fastestLap([entry], course)
    const best = lap && fastestLap(ridden, course)
    if (lap && best && lapOutcome(entry, lap.seconds, best.seconds) === 'record')
      found.push({
        kind: 'bestLap',
        value: lap.seconds,
        name: raceCourse(course).name,
        previous: best.seconds,
        previousAtMs: best.ride.finishedAtMs,
      })
  }

  // Over one lap the Route time and the lap are the same ride round, so the best lap says it.
  const lapSaidIt =
    entry.kind === 'route' && entry.laps === 1 && found.some((m) => m.kind === 'bestLap')
  if (entry.kind === 'route' && entry.finishSeconds !== null && !lapSaidIt) {
    const key = routeBestKey(entry.routeId, entry.laps)
    const best = recordsFromRides(ridden).routeBests.find(
      (ride) => routeBestKey(ride.routeId, ride.laps) === key,
    )
    if (best && entry.finishSeconds < best.finishSeconds) {
      const road = entry.summary?.layout.name ?? entry.routeId
      found.push({
        kind: 'routeBest',
        value: entry.finishSeconds,
        name: entry.laps > 1 ? `${road}, ${formatLaps(entry.laps)}` : road,
        previous: best.finishSeconds,
        previousAtMs: best.finishedAtMs,
      })
    }
  }

  found.push(...allTime.slice(0, 1))

  if (entry.kind === 'training' && entry.bossWon && !entry.forfeited) {
    const atDepth = ridden.filter((ride) => ride.kind === 'training' && ride.depth === entry.depth)
    if (!recordsFromRides(atDepth).bosses.has(entry.rideType))
      found.push({
        kind: 'bossDepth',
        value: entry.depth,
        name: rideTypes[entry.rideType].boss.name,
      })
  }

  if (
    entry.kind === 'race' &&
    entry.finished &&
    entry.place === 1 &&
    !ridden.some(
      (ride) =>
        ride.kind === 'race' && ride.course === entry.course && ride.finished && ride.place === 1,
    )
  )
    found.push({ kind: 'courseWin', value: entry.seconds, name: raceCourse(entry.course).name })

  found.push(...recent.slice(0, 1))

  const longest = mostIn(ridden, (ride) => ride.trainerActiveSeconds!)
  if (
    ridden.length >= ridesBeforeRecords &&
    longest &&
    entry.trainerActiveSeconds! - longest.value >= 60
  )
    found.push({ kind: 'longestRide', value: entry.trainerActiveSeconds!, ...beat(longest) })

  const count = markPassed(rideCountMarks, ridden.length, ridden.length + 1)
  if (count !== null) found.push({ kind: 'rideCount', value: count })

  const before = ridden.reduce((sum, ride) => sum + (ride.virtualDistanceMeters ?? 0), 0)
  const distance = markPassed(distanceMarks, before, before + (entry.virtualDistanceMeters ?? 0))
  if (distance !== null) found.push({ kind: 'distance', value: distance })

  return [...found, ...chainGoal, ...allTime.slice(1), ...recent.slice(1)]
}

export const durations: Record<PeakSeconds, string> = {
  5: '5 s',
  15: '15 s',
  60: '1 min',
  300: '5 min',
  600: '10 min',
  1200: '20 min',
}
export const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export function describeMilestone({
  kind,
  value,
  seconds,
  name,
  previous,
  previousAtMs,
}: Milestone): { title: string; detail: string | null } {
  /** "7 W more than 21 Nov". Null without the old value, which only a Backup could leave out. */
  const than = (words: (now: number, before: number) => string) =>
    previous === undefined || previousAtMs === undefined
      ? null
      : `${words(value, previous)} than ${shortDate(previousAtMs)}`
  const faster = than((now, before) => `${(before - now).toFixed(2)} s faster`)
  const watts = than((now, before) => `${now - before} W more`)
  const on = name === undefined ? '' : ` on ${name}`
  const duration = seconds === undefined ? 'power' : durations[seconds]
  switch (kind) {
    case 'bestLap':
      return { title: `Best lap ever${on}: ${lapClock(value)}`, detail: faster }
    case 'routeBest':
      return { title: `Best time${on}: ${lapClock(value)}`, detail: faster }
    case 'powerAllTime':
      return { title: `Best ${duration} ever: ${value} W`, detail: watts }
    case 'bossDepth':
      return {
        title: `First win over ${name ?? 'a Boss'} at Depth ${value}`,
        detail: `Depth ${value + 1} is open`,
      }
    case 'courseWin':
      return { title: `First Race win${on}`, detail: null }
    case 'power90Days':
      return { title: `Best ${duration} in 90 days: ${value} W`, detail: watts }
    case 'longestRide':
      return {
        title: `Longest Ride: ${Math.floor(value / 60)} min`,
        detail: than((now, before) => `${Math.floor((now - before) / 60)} min more`),
      }
    case 'rideCount':
      return { title: `${value} Rides`, detail: null }
    case 'distance':
      return { title: `${(value / 1000).toLocaleString()} km ridden`, detail: null }
    case 'chainGoal':
      return { title: `Chain ${value}`, detail: 'Weekly goal met' }
  }
}
