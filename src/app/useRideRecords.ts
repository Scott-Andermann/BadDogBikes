import { useEffect, useState } from 'react'
import type { Peaks } from '../core/ride-metrics'
import type { RaceTrackId } from '../race/protocol'
import { fastestLap } from './bestLap'
import { hasPowerHistory, onTrainer, peaksKnown, withinNinetyDays } from './milestones'
import { powerBests } from './progress'
import { loadRides, type RideEntry } from './rideHistory'

export type RideRecords = { peaks: Peaks; bestLapSeconds: number | null }

/** What a Ride starting `now` has to beat. No `peaks` until past Rides can say what a best is, as in milestones. */
export function rideRecords(rides: readonly RideEntry[], now: Date, course?: RaceTrackId): RideRecords {
  const ridden = rides.filter(onTrainer)
  const peaks: Peaks = {}
  if (hasPowerHistory(ridden) && peaksKnown(withinNinetyDays(ridden, now.getTime())))
    for (const { seconds, days90 } of powerBests(ridden, now)) if (days90) peaks[seconds] = days90.watts
  return { peaks, bestLapSeconds: course ? (fastestLap(rides, course)?.seconds ?? null) : null }
}

/** Undefined while loading, or if the past Rides can't be read: nothing is called out then, and the Ride goes on without. */
export function useRideRecords(pending: Promise<void>, course?: RaceTrackId): RideRecords | undefined {
  const [records, setRecords] = useState<RideRecords>()
  useEffect(() => {
    let active = true
    pending.then(loadRides).then(
      (rides) => { if (active) setRecords(rideRecords(rides, new Date(), course)) },
      () => {},
    )
    return () => { active = false }
  }, [pending, course])
  return records
}
