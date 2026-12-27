import type { RaceTrackId } from '../race/protocol'
import { fastestLap, lapTimesOf } from './bestLap'
import type { RideEntry } from './rideHistory'
import type { RideType } from './ridePlan'
import { routeBestKey } from './profile'

type Race = Extract<RideEntry, { kind: 'race' }>
type Route = Extract<RideEntry, { kind: 'route' }> & { finishSeconds: number }
type Training = Extract<RideEntry, { kind: 'training' }>

type BossRecord = { clears: number; first: Training; deepest: Training }

const isMeasurement = (value: number | null): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

function keepBest<T extends RideEntry>(
  records: Map<string, T>,
  key: string,
  ride: T,
  score: (entry: T) => number,
) {
  const previous = records.get(key)
  if (
    !previous ||
    score(ride) < score(previous) ||
    (score(ride) === score(previous) && ride.finishedAtMs < previous.finishedAtMs)
  ) {
    records.set(key, ride)
  }
}

export function recordsFromRides(rides: readonly RideEntry[]) {
  let virtualDistanceMeters = 0
  let virtualDistanceRides = 0
  let trainerDistanceMeters = 0
  let trainerDistanceRides = 0
  let trainerActiveSeconds = 0
  let trainerRides = 0
  let raceWins = 0
  let racePodiums = 0
  let raceFinishes = 0
  // Pad watts are made up, so a time set on the pads is no best. Wins and podiums still count.
  const raceBests = new Map<string, Race>()
  const courses = new Set<RaceTrackId>()
  const routeBests = new Map<string, Route>()
  const bosses = new Map<RideType, BossRecord>()

  for (const ride of rides) {
    if (
      isMeasurement(ride.trainerActiveSeconds) &&
      isMeasurement(ride.virtualDistanceMeters ?? null)
    ) {
      virtualDistanceMeters += ride.virtualDistanceMeters!
      virtualDistanceRides++
    }
    if (isMeasurement(ride.trainerActiveSeconds) && isMeasurement(ride.trainerDistanceMeters)) {
      trainerDistanceMeters += ride.trainerDistanceMeters
      trainerDistanceRides++
    }
    if (isMeasurement(ride.trainerActiveSeconds)) {
      trainerActiveSeconds += ride.trainerActiveSeconds
      trainerRides++
    }
    if (ride.kind === 'race' && ride.finished) {
      raceFinishes++
      if (ride.place === 1) raceWins++
      if (ride.place >= 1 && ride.place <= 3) racePodiums++
      if (isMeasurement(ride.trainerActiveSeconds))
        keepBest(raceBests, routeBestKey(ride.course, ride.laps), ride, (race) => race.seconds)
    }
    if (ride.kind === 'race') courses.add(ride.course)
    if (ride.kind === 'route') courses.add(ride.routeId as RaceTrackId)
    if (
      ride.kind === 'route' &&
      ride.finishSeconds !== null &&
      isMeasurement(ride.trainerActiveSeconds)
    ) {
      keepBest(
        routeBests,
        routeBestKey(ride.routeId, ride.laps),
        { ...ride, finishSeconds: ride.finishSeconds },
        (route) => route.finishSeconds,
      )
    }
    if (ride.kind === 'training' && ride.bossWon && !ride.forfeited) {
      const previous = bosses.get(ride.rideType)
      const first =
        !previous || ride.finishedAtMs < previous.first.finishedAtMs ? ride : previous.first
      const deepest =
        !previous ||
        ride.depth > previous.deepest.depth ||
        (ride.depth === previous.deepest.depth && ride.finishedAtMs < previous.deepest.finishedAtMs)
          ? ride
          : previous.deepest
      bosses.set(ride.rideType, { clears: (previous?.clears ?? 0) + 1, first, deepest })
    }
  }

  const raceLapBests = [...courses].flatMap((course) => {
    const best = fastestLap(rides, course)
    if (!best) return []
    const ride = best.ride as Race | Route
    // An entry with no summary was one lap.
    const lap = lapTimesOf(ride).indexOf(best.seconds) + 1 || 1
    return [{ ride, lap, seconds: best.seconds }]
  })

  return {
    virtualDistanceMeters: virtualDistanceRides > 0 ? virtualDistanceMeters : null,
    trainerDistanceMeters: trainerDistanceRides > 0 ? trainerDistanceMeters : null,
    trainerDistanceRides,
    trainerActiveSeconds: trainerRides > 0 ? trainerActiveSeconds : null,
    trainerRides,
    raceWins,
    racePodiums,
    raceFinishes,
    raceLapBests,
    raceBests: [...raceBests.values()],
    routeBests: [...routeBests.values()],
    bosses,
  }
}
