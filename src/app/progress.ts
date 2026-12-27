// How the rider is getting on over many Rides, for the Records Hall. Trainer Rides only.
import { peakSeconds, type PeakSeconds } from '../core/ride-metrics'
import { dayOf } from '../progression/chain'
import {
  distanceMarks,
  mostIn,
  nextMark,
  onTrainer,
  rideCountMarks,
  withinNinetyDays,
} from './milestones'
import type { RideEntry } from './rideHistory'

/** Built from calendar days, not spans of 24 h, so a clock change can't move a week's start. */
const mondayOf = (date: Date, weeksBack = 0) =>
  dayOf(
    new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() - ((date.getDay() + 6) % 7) - 7 * weeksBack,
    ),
  )

/** Oldest first, ending with this week. */
export function weeklyLoad(
  rides: readonly RideEntry[],
  now: Date,
  weeks = 8,
): { monday: string; load: number }[] {
  const loads = new Map<string, number>()
  for (const ride of rides.filter(onTrainer)) {
    const monday = mondayOf(new Date(ride.finishedAtMs))
    loads.set(monday, (loads.get(monday) ?? 0) + (ride.numbers?.load ?? 0))
  }
  return Array.from({ length: weeks }, (_, i) => {
    const monday = mondayOf(now, weeks - 1 - i)
    return { monday, load: loads.get(monday) ?? 0 }
  })
}

type Total = { seconds: number; meters: number; rides: number }

export function totals(rides: readonly RideEntry[], now: Date): Record<'month' | 'year', Total> {
  const month = { seconds: 0, meters: 0, rides: 0 }
  const year = { seconds: 0, meters: 0, rides: 0 }
  for (const ride of rides.filter(onTrainer)) {
    const finished = new Date(ride.finishedAtMs)
    if (finished.getFullYear() !== now.getFullYear()) continue
    for (const total of finished.getMonth() === now.getMonth() ? [month, year] : [year]) {
      total.seconds += ride.trainerActiveSeconds!
      total.meters += ride.virtualDistanceMeters ?? 0
      total.rides++
    }
  }
  return { month, year }
}

type Held = { watts: number; ride: RideEntry } | null
export type PowerBest = { seconds: PeakSeconds; days90: Held; allTime: Held }

export function powerBests(rides: readonly RideEntry[], now: Date): PowerBest[] {
  const ridden = rides.filter(onTrainer)
  const lately = withinNinetyDays(ridden, now.getTime())
  return peakSeconds.map((seconds) => {
    const held = (among: RideEntry[]): Held => {
      const best = mostIn(among, (ride) => ride.peaks?.[seconds])
      return best && { watts: best.value, ride: best.ride }
    }
    return { seconds, days90: held(lately), allTime: held(ridden) }
  })
}

export function nextMilestones(
  rides: readonly RideEntry[],
): { kind: 'distance' | 'rideCount'; value: number; target: number }[] {
  const ridden = rides.filter(onTrainer)
  const meters = ridden.reduce((sum, ride) => sum + (ride.virtualDistanceMeters ?? 0), 0)
  return [
    { kind: 'distance', value: meters, target: nextMark(distanceMarks, meters) },
    { kind: 'rideCount', value: ridden.length, target: nextMark(rideCountMarks, ridden.length) },
  ]
}
