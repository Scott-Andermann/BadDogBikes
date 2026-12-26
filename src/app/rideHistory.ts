// Every finished or Forfeited Ride, kept on the phone: one AsyncStorage entry each, plus a FIT file where the Ride was recorded.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { readRideFit } from '../core/fit-read'
import { buildRideFit, type RideRecording } from '../core/ride-fit'
import { powerPeaks, rideNumbers, type Peaks, type RideNumbers } from '../core/ride-metrics'
import { rideSeconds } from '../core/ride-seconds'
import type { RaceTrackId } from '../race/protocol'
import type { RouteLayout } from '../race/routes'
import type { GhostLap } from '../route/ghost'
import { bestLapOf, roadOf, type BestLap } from './bestLap'
import { climbTimes, type ClimbTime } from './climbs'
import type { Earnings, Profile, RaceResult, RampRide, RideReport, RideResult, RouteReport } from './profile'
import { fitFilePattern } from './backupSchema'
import { deviceFiles } from './deviceFiles'
import { milestonesOf, type Milestone } from './milestones'
import { raceCourse, raceCourses } from './raceCourse'
import { buildChart, chartFileName, chartFilePattern, encodeChart, type RideChart } from './rideChart'
import type { RideType } from './ridePlan'
import { tellRider } from './tellRider'
import type { RouteRideEnd } from './RouteRideScreen'

type SummaryRoute = Pick<RouteLayout, 'name' | 'traps'>

export const keyPrefix = 'badDogBikes.ride.v1.'

type Common = {
  version: 1
  /** The finish time in ms: unique in practice, and it sorts newest first. */
  id: number
  /** Real time; the demo's day offset does not apply. */
  finishedAtMs: number
  minutesRidden: number
  virtualDistanceMeters?: number | null
  trainerDistanceMeters: number | null
  trainerActiveSeconds: number | null
  /** Rep earned by this Ride. */
  rep: number
  /** Null for a Ride with no recording. */
  averageWatts: number | null
  /** The name of the FIT file in the rides folder; null if the Ride was not recorded or the file could not be written. */
  fitFile: string | null
  // What follows is only ever set for a Ride on a trainer.
  /** The rider as they were when the Ride started. */
  riderFtp?: number
  riderKg?: number
  numbers?: RideNumbers
  /** Absent: never worked out. Empty: worked out, and nothing to show. */
  peaks?: Peaks
  bestLap?: BestLap
  climbs?: ClimbTime[]
  hasHeartRate?: boolean
  /** As they stood when the Ride was saved, never worked out again. */
  milestones?: Milestone[]
}

export type RideEntry = Common & (
  | { kind: 'training'; rideType: RideType; /** The Depth ridden, not the one a Boss win opened. */ depth: number; passes: number; challenges: number; bossWon: boolean; forfeited: boolean; summary?: { ride: Omit<RideResult, 'recording'>; report: RideReport } }
  | { kind: 'race'; course: RaceTrackId; laps: number; finished: boolean; place: number; fieldSize: number; seconds: number; summary?: { race: Omit<RaceResult, 'recording'>; report: Earnings; courseName: string } }
  | { kind: 'route'; routeId: string; laps: number; finishSeconds: number | null; isBest: boolean; summary?: { layout: SummaryRoute; end: RouteRideEnd; report: RouteReport } }
  | { kind: 'ramp'; ftp: number | null; summary?: { ride: Omit<RampRide, 'recording'>; earnings: Earnings; currentFtp: number } }
)

const average = (recording?: RideRecording): number | null =>
  recording && recording.samples.some((sample) => !sample.distanceOnly)
    ? Math.round(recording.samples.filter((sample) => !sample.distanceOnly).reduce((sum, x) => sum + x.powerWatts, 0) / recording.samples.filter((sample) => !sample.distanceOnly).length)
    : null

/** `past` is null when the Rides before this one could not be read. */
export type SavedRide = { entry: RideEntry; chart: RideChart | null; past: RideEntry[] | null }
export type RiderNow = Pick<Profile, 'ftp' | 'riderKg'>

/** The most a Backup accepts: a sensor gone wrong over a long Ride could pass it. */
const maxLoad = 100_000

/** The totals a trainer Ride keeps. Pad watts are made up, so a Ride on the pads gets none. */
function totals(trainerActiveSeconds: number | undefined, recording?: RideRecording, rider?: RiderNow): Partial<Common> {
  if (trainerActiveSeconds === undefined) return {}
  const rows = recording ? rideSeconds(recording) : []
  const numbers = rider && rideNumbers(rows, rider.ftp)
  return {
    ...(rider && { riderFtp: rider.ftp, riderKg: rider.riderKg }),
    ...(numbers && { numbers: { ...numbers, load: numbers.load === null ? null : Math.min(maxLoad, numbers.load) } }),
    peaks: powerPeaks(rows),
    hasHeartRate: rows.some((row) => row.heartRateBpm !== null),
  }
}

const common = (finishedAtMs: number, minutesRidden: number, earnings: Earnings, recording?: RideRecording, metrics?: Pick<RideResult, 'trainerActiveSeconds' | 'trainerDistanceMeters' | 'virtualDistanceMeters'>, rider?: RiderNow): Common => ({
  ...totals(metrics?.trainerActiveSeconds, recording, rider),
  version: 1, id: finishedAtMs, finishedAtMs, minutesRidden, rep: earnings.rep.total, averageWatts: average(recording), fitFile: null,
  virtualDistanceMeters: metrics?.virtualDistanceMeters ?? null,
  trainerDistanceMeters: metrics?.trainerDistanceMeters ?? null,
  trainerActiveSeconds: metrics?.trainerActiveSeconds ?? null,
})

export function trainingEntry({ recording, ...ride }: RideResult, report: RideReport, finishedAtMs: number, rider?: RiderNow): RideEntry {
  return {
    ...common(finishedAtMs, ride.minutesRidden, report, recording, ride, rider),
    kind: 'training', rideType: ride.type, depth: report.depthBefore, passes: ride.records.filter((r) => r.passed).length,
    challenges: ride.records.length, bossWon: report.bossWon, forfeited: ride.forfeited,
    summary: { ride, report },
  }
}

export function raceEntry({ recording, ...race }: RaceResult, report: Earnings, finishedAtMs: number, rider?: RiderNow): RideEntry {
  const road = race.trainerActiveSeconds !== undefined && race.finished ? roadOf(race.track) : null
  const bestLap = road ? bestLapOf({ lapTimes: race.lapTimes ?? [], lapMeters: race.lapMeters, solo: false, road }) : null
  return {
    ...common(finishedAtMs, (race.warmupSeconds + race.seconds) / 60, report, recording, race, rider),
    ...(bestLap && { bestLap }),
    kind: 'race', course: race.track, laps: race.laps, finished: race.finished, place: race.place, fieldSize: race.standings.length, seconds: race.seconds,
    summary: { race, report, courseName: raceCourse(race.track).name },
  }
}

/** A Route Ride's climbs, and its best lap if it got to the line. */
function onTheRoad({ result: ride, recording, courseEnd }: RouteRideEnd): Pick<Common, 'bestLap' | 'climbs'> {
  const layout = raceCourses.find((course) => course.id === ride.routeId)?.route
  if (ride.trainerActiveSeconds === undefined || !layout) return {}
  const finished = ride.finishSeconds !== null || ride.timeTrial?.finished
  const bestLap = finished
    ? bestLapOf({
        lapTimes: ride.lapTimes ?? [], lapMeters: layout.lengthMeters, solo: true, road: roadOf(ride.routeId as RaceTrackId)!,
        // A Time Trial's run-up is a whole lap of the course clock, though only its last stretch is ridden.
        ...(ride.runUpSeconds !== undefined && { runUp: { seconds: ride.runUpSeconds, meters: layout.lengthMeters } }),
      })
    : null
  return { ...(bestLap && { bestLap }), climbs: climbTimes(layout, recording ? rideSeconds(recording) : [], courseEnd) }
}

export function routeEntry(layout: SummaryRoute, end: RouteRideEnd, report: RouteReport, finishedAtMs: number, rider?: RiderNow): RideEntry {
  // Only what is named here is saved: the recording, the Ghost and the course end stay in memory.
  const { result: ride, recording, traps: trapResults, ridingSeconds } = end
  const { name, traps } = layout
  return {
    ...common(finishedAtMs, ride.minutesRidden, report, recording, ride, rider),
    ...onTheRoad(end),
    kind: 'route', routeId: ride.routeId, laps: ride.laps, finishSeconds: ride.finishSeconds, isBest: report.isBest,
    summary: { layout: { name, traps }, end: { result: ride, traps: trapResults, ...(ridingSeconds !== undefined && { ridingSeconds }) }, report },
  }
}

export const rampEntry = ({ recording, ...ride }: RampRide, earnings: Earnings, currentFtp: number, finishedAtMs: number, rider?: RiderNow): RideEntry => ({
  ...common(finishedAtMs, ride.minutesRidden, earnings, recording, ride, rider),
  kind: 'ramp', ftp: ride.demo ? null : ride.ftp,
  summary: { ride, earnings, currentFtp },
})

/** Where FIT files go. Only the name is saved with an entry: the folder's full path changes when iOS updates the app. */
export type RideFiles = {
  write(name: string, bytes: Uint8Array): Promise<void>
  uri(name: string): Promise<string>
  read(name: string): Promise<Uint8Array>
  has(name: string): Promise<boolean>
  remove(name: string): Promise<void>
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Reads well when shared, and differs for two Rides on one day. */
export function fitFileName(finishedAtMs: number): string {
  const d = new Date(finishedAtMs)
  return `badDogBikes-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.fit`
}

/**
 * The FIT file first, then the entry, so an entry never points at a missing file. The chart file is last, so full
 * storage costs the charts before the Ride. Never throws; the entry and chart come back even if they were not saved.
 */
async function store(entry: RideEntry, recording: RideRecording | undefined, files: RideFiles | null, ghostBefore?: GhostLap | null) {
  let fitFile: string | null = null
  if (recording && files) {
    try {
      const name = fitFileName(entry.finishedAtMs)
      await files.write(name, buildRideFit(recording.startedAtMs, recording.samples, recording.pauses, recording.distanceMeters).bytes)
      fitFile = name
    } catch {
      // The rider still has the Ride in the list, and the summary can export from memory.
    }
  }
  const kept: RideEntry = { ...entry, fitFile }
  let chart: RideChart | null = null
  if (entry.trainerActiveSeconds !== null && recording) {
    try {
      chart = buildChart(entry.id, recording, ghostBefore)
    } catch {
      // The Ride is kept; only its charts are missing.
    }
  }
  try {
    await AsyncStorage.setItem(keyPrefix + entry.id, JSON.stringify(kept))
  } catch {
    return { saved: false, entry: kept, chart }
  }
  if (chart && files) {
    try {
      await files.write(chartFileName(entry.id), encodeChart(chart))
    } catch {
      // As above.
    }
  }
  return { saved: true, entry: kept, chart }
}

/** Returns false if the entry could not be saved; never throws. */
export async function saveRide(entry: RideEntry, recording?: RideRecording, files: RideFiles | null = deviceFiles, ghostBefore?: GhostLap | null): Promise<boolean> {
  return (await store(entry, recording, files, ghostBefore)).saved
}

const kinds = ['training', 'race', 'route', 'ramp']

const readable = (value: unknown): value is RideEntry => {
  const entry = value as Partial<RideEntry> | null
  return typeof entry === 'object' && entry !== null && entry.version === 1 && Number.isFinite(entry.id) && Number.isFinite(entry.finishedAtMs)
    && kinds.includes(entry.kind as string) && (entry.fitFile === null || typeof entry.fitFile === 'string')
}

/** Newest first. An entry that cannot be read is left out and does not hide the others. Throws if storage itself fails. */
export async function loadRides(): Promise<RideEntry[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(keyPrefix))
  const pairs = await AsyncStorage.multiGet(keys)
  return pairs
    .flatMap(([, raw]) => {
      try { const entry: unknown = JSON.parse(raw ?? 'null'); return readable(entry) ? [entry] : [] } catch { return [] }
    })
    .sort((a, b) => b.finishedAtMs - a.finishedAtMs)
}

/** A mistake here must not cost the rider the Ride. */
function withMilestones(entry: RideEntry, past: readonly RideEntry[]): RideEntry {
  try {
    const milestones = milestonesOf(entry, past)
    return milestones.length ? { ...entry, milestones } : entry
  } catch {
    return entry
  }
}

/** Waits for `pending`, loads the past Rides, then saves this one, and says so if it could not be kept. Never rejects. */
export async function keepRide(
  entry: RideEntry,
  recording: RideRecording | undefined,
  { pending, ghostBefore, tell = tellRider }: { pending: Promise<void>; ghostBefore?: GhostLap | null; tell?: (title: string, message: string) => void },
): Promise<SavedRide> {
  await pending.catch(() => {})
  const past = await loadRides().then((rides) => rides.filter((ride) => ride.finishedAtMs < entry.finishedAtMs), () => null)
  // Without the past Rides, everything would look like a first.
  const { saved, ...ride } = await store(past ? withMilestones(entry, past) : entry, recording, deviceFiles, ghostBefore)
  if (!saved) tell('Ride not saved', 'This Ride could not be added to your Ride history. Your Rep is kept.')
  return { ...ride, past }
}

/** Removes as many as will go. Names can come from storage, so only the ones the app makes are touched. Never rejects. */
export async function removeRideFiles(files: RideFiles, names: string[]): Promise<void> {
  await Promise.allSettled(names.filter((name) => fitFilePattern.test(name) || chartFilePattern.test(name)).map(async (name) => files.remove(name)))
}

/** The entry first, then its files, so an entry never points at a missing file. False means the Ride is still there. Never rejects. */
export async function deleteRide({ id, fitFile }: RideEntry, files: RideFiles | null = deviceFiles): Promise<boolean> {
  // A late write of power bests could bring the Ride back.
  await stopFillingInPeaks()
  try {
    await AsyncStorage.removeItem(keyPrefix + id)
  } catch {
    return false
  }
  if (files) await removeRideFiles(files, [chartFileName(id), ...(fitFile === null ? [] : [fitFile])])
  return true
}

let stopper = new AbortController()
let filling = Promise.resolve()

/**
 * Adds `peaks` to trainer Rides that lack it, one file at a time. A file that is missing or cannot be decoded gets `{}`, so it is not
 * tried again. It runs beside saves, never ahead of them. Never rejects.
 */
export function fillInPeaks(files: RideFiles | null = deviceFiles): Promise<void> {
  filling = Promise.all([filling, fill(files, stopper.signal)]).then(() => {})
  return filling
}

/** Resolves once no more peaks will be written. Wait for it before replacing or deleting stored Rides. */
export function stopFillingInPeaks(): Promise<void> {
  stopper.abort()
  stopper = new AbortController()
  return filling
}

async function fill(files: RideFiles | null, signal: AbortSignal): Promise<void> {
  if (!files) return
  try {
    for (const { id, fitFile, peaks, trainerActiveSeconds } of await loadRides()) {
      if (signal.aborted) return
      if (typeof trainerActiveSeconds !== 'number' || !fitFile || peaks) continue
      const recording = (await files.has(fitFile)) ? readRideFit(await files.read(fitFile)) : null
      const found = recording ? powerPeaks(rideSeconds({ ...recording, startedAtMs: 0 })) : {}
      // Read again just before writing: the Ride may have been deleted meanwhile.
      const raw = await AsyncStorage.getItem(keyPrefix + id)
      if (signal.aborted) return
      if (raw !== null) await AsyncStorage.setItem(keyPrefix + id, JSON.stringify({ ...JSON.parse(raw), peaks: found }))
    }
  } catch {
    // Storage failed, which says nothing about the files. Stuck storage takes seconds to fail each time, so the next launch tries again.
  }
}

export const recordTraining = (ride: RideResult, report: RideReport, rider: RiderNow, pending: Promise<void>) => keepRide(trainingEntry(ride, report, Date.now(), rider), ride.recording, { pending })
export const recordRace = (race: RaceResult, report: Earnings, rider: RiderNow, pending: Promise<void>) => keepRide(raceEntry(race, report, Date.now(), rider), race.recording, { pending })
export const recordRoute = (layout: SummaryRoute, end: RouteRideEnd, report: RouteReport, rider: RiderNow, pending: Promise<void>) => keepRide(routeEntry(layout, end, report, Date.now(), rider), end.recording, { pending, ghostBefore: end.ghostBefore })
export const recordRamp = (ride: RampRide, earnings: Earnings, currentFtp: number, rider: RiderNow, pending: Promise<void>) => keepRide(rampEntry(ride, earnings, currentFtp, Date.now(), rider), ride.recording, { pending })
