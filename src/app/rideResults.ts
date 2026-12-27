// What each Ride screen reports when the Ride ends, apart from the screens so tests can build it from the same code.
import type { createRideRecorder } from '../core/ride-recorder'
import { payLevel } from '../racing/difficulty'
import type { RampView } from '../game/rampSession'
import { dogOf, placeOf, raceOver, standings, type RaceState } from '../racing/raceSim'
import { riddenMeters } from '../race/routes'
import { rideMeters, startMeters, type RouteState } from '../route/routeSim'
import type { RampRide, RaceResult } from './profile'
import type { RouteRideEnd } from './RouteRideScreen'
import type { RaceTrackId } from '../race/protocol'

type Recorder = Pick<ReturnType<typeof createRideRecorder>, 'distanceMeters' | 'recording'>

/** A Race as it stands when it ends, at the line or wherever the rider quit. `recorder` is null without a trainer. */
export function raceResult({
  race,
  track,
  laps,
  lapMeters,
  lapTimes,
  warmupSeconds,
  onTrainer,
  recorder,
  virtualDistanceMeters,
}: {
  race: RaceState
  track: RaceTrackId
  laps: number
  lapMeters: number
  lapTimes: readonly number[]
  warmupSeconds: number
  onTrainer: boolean
  recorder: Recorder | null
  virtualDistanceMeters: number
}): RaceResult {
  const seconds = dogOf(race).finishedAt ?? race.t
  const traps = dogOf(race).traps.results
  return {
    track,
    laps,
    lapMeters,
    finished: raceOver(race),
    place: placeOf(race, 'dog'),
    seconds,
    warmupSeconds,
    cardsEnabled: race.cardsEnabled,
    cardsPlayed: race.cardsPlayed,
    difficulty: payLevel(race.levelSeconds, race.difficulty),
    lapTimes: [...lapTimes],
    standings: standings(race).map((x) => ({
      name: x.name,
      you: x.style === null,
      seconds: x.finishedAt,
      meters: x.meters,
    })),
    trainerActiveSeconds: onTrainer ? warmupSeconds + seconds : undefined,
    trainerDistanceMeters: recorder?.distanceMeters(),
    virtualDistanceMeters,
    recording: recorder?.recording(),
    ...(traps.length > 0 && { traps }),
  }
}

/** Adds the time of each lap completed between two steps of a Route Ride. */
export function addLapTimes(lapTimes: number[], previous: RouteState, next: RouteState): void {
  while (lapTimes.length < next.laps) {
    const line = (lapTimes.length + 1) * next.layout.lengthMeters
    if (next.meters < line || next.meters <= previous.meters) break
    const at =
      previous.seconds +
      ((next.seconds - previous.seconds) * (line - previous.meters)) /
        (next.meters - previous.meters)
    lapTimes.push(at - lapTimes.reduce((sum, value) => sum + value, 0))
  }
}

export function routeRideEnd({
  state: s,
  forfeited,
  lapTimes,
  onTrainer,
  trainerDistanceMeters,
  recording,
  ghostBefore,
  record = { bestLapSeconds: null, attempts: 0 },
}: {
  state: RouteState
  forfeited: boolean
  lapTimes: readonly number[]
  onTrainer: boolean
  /** A Time Trial's records as the Ride ends. */
  record?: { bestLapSeconds: number | null; attempts: number }
  trainerDistanceMeters: number | undefined
  recording: RouteRideEnd['recording']
  ghostBefore?: RouteRideEnd['ghostBefore']
}): RouteRideEnd {
  const finished = !forfeited && s.finished
  // A Time Trial's run-up counts as a lap of the simulation: it is neither timed nor part of the distance chosen.
  const trial = s.runUp !== undefined
  const laps = trial ? s.laps - 1 : s.laps
  return {
    result: {
      lapTimes: lapTimes.slice(trial ? 1 : 0),
      routeId: s.layout.id,
      laps,
      minutesRidden: Math.round(s.seconds / 60),
      // A Time Trial has no total time: its records are the best lap and the attempts.
      finishSeconds: finished && !trial ? s.seconds : null,
      lengthMeters: trial ? s.layout.lengthMeters * laps : rideMeters(s),
      climbMeters: s.layout.climbMeters * laps,
      trainerActiveSeconds: onTrainer ? s.seconds : undefined,
      trainerDistanceMeters,
      virtualDistanceMeters: riddenMeters(s.layout, s.meters - startMeters(s)),
      ...(trial && { timeTrial: { finished, ...record } }),
      // lapTimes leaves the run-up out, so its time goes on its own: the best lap starts after it.
      ...(trial && lapTimes.length > 0 && { runUpSeconds: lapTimes[0] }),
    },
    traps: s.traps.results,
    recording,
    ghostBefore,
    courseEnd: { rideSeconds: s.seconds, courseMeters: s.meters },
  }
}

/** A Ramp Test as the rider leaves it. Without a trainer it is a demo. */
export function rampRide({
  view,
  onTrainer,
  recorder,
  virtualDistanceMeters,
}: {
  view: Pick<RampView, 'minutes' | 'result'>
  onTrainer: boolean
  recorder: Recorder | null
  virtualDistanceMeters: number
}): RampRide {
  const { minutes, result } = view
  const ride = {
    minutesRidden: Math.round(minutes),
    ftp: result?.ftp ?? null,
    bestMinuteWatts: result?.bestMinuteWatts ?? null,
  }
  return onTrainer
    ? {
        ...ride,
        trainerActiveSeconds: minutes * 60,
        trainerDistanceMeters: recorder?.distanceMeters(),
        virtualDistanceMeters,
        recording: recorder?.recording(),
      }
    : { ...ride, demo: true }
}
