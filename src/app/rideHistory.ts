// Every finished or Forfeited Ride, kept on the phone: one AsyncStorage entry each, plus a FIT file where the Ride was recorded.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Alert, Platform } from 'react-native'
import { buildRideFit, type RideRecording } from '../core/ride-fit'
import type { RaceTrackId } from '../race/protocol'
import type { RouteLayout } from '../race/routes'
import type { Earnings, RaceResult, RampRide, RideReport, RideResult, RouteReport } from './profile'
import { raceCourse } from './raceCourse'
import type { RideType } from './ridePlan'
import type { RouteRideEnd } from './RouteRideScreen'

type SummaryRoute = Pick<RouteLayout, 'name' | 'traps'>

const keyPrefix = 'badDogBikes.ride.v1.'
const folder = 'rides'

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

const common = (finishedAtMs: number, minutesRidden: number, earnings: Earnings, recording?: RideRecording, metrics?: Pick<RideResult, 'trainerActiveSeconds' | 'trainerDistanceMeters' | 'virtualDistanceMeters'>): Common => ({
  version: 1, id: finishedAtMs, finishedAtMs, minutesRidden, rep: earnings.rep.total, averageWatts: average(recording), fitFile: null,
  virtualDistanceMeters: metrics?.virtualDistanceMeters ?? null,
  trainerDistanceMeters: metrics?.trainerDistanceMeters ?? null,
  trainerActiveSeconds: metrics?.trainerActiveSeconds ?? null,
})

export function trainingEntry({ recording, ...ride }: RideResult, report: RideReport, finishedAtMs: number): RideEntry {
  return {
    ...common(finishedAtMs, ride.minutesRidden, report, recording, ride),
    kind: 'training', rideType: ride.type, depth: report.depthBefore, passes: ride.records.filter((r) => r.passed).length,
    challenges: ride.records.length, bossWon: report.bossWon, forfeited: ride.forfeited,
    summary: { ride, report },
  }
}

export function raceEntry({ recording, ...race }: RaceResult, report: Earnings, finishedAtMs: number): RideEntry {
  return {
    ...common(finishedAtMs, (race.warmupSeconds + race.seconds) / 60, report, recording, race),
    kind: 'race', course: race.track, laps: race.laps, finished: race.finished, place: race.place, fieldSize: race.standings.length, seconds: race.seconds,
    summary: { race, report, courseName: raceCourse(race.track).name },
  }
}

export function routeEntry(layout: SummaryRoute, end: RouteRideEnd, report: RouteReport, finishedAtMs: number): RideEntry {
  const { result: ride, recording, ...summaryEnd } = end
  const { name, traps } = layout
  return {
    ...common(finishedAtMs, ride.minutesRidden, report, recording, ride),
    kind: 'route', routeId: ride.routeId, laps: ride.laps, finishSeconds: ride.finishSeconds, isBest: report.isBest,
    summary: { layout: { name, traps }, end: { ...summaryEnd, result: ride }, report },
  }
}

export const rampEntry = ({ recording, ...ride }: RampRide, earnings: Earnings, currentFtp: number, finishedAtMs: number): RideEntry => ({
  ...common(finishedAtMs, ride.minutesRidden, earnings, recording, ride),
  kind: 'ramp', ftp: ride.demo ? null : ride.ftp,
  summary: { ride, earnings, currentFtp },
})

/** Where FIT files go. Only the name is saved with an entry: the folder's full path changes when iOS updates the app. */
export type RideFiles = {
  write(name: string, bytes: Uint8Array): Promise<void>
  uri(name: string): Promise<string>
}

/** Null on the web, which has no document folder: Rides still save, without a FIT file. */
export const deviceFiles: RideFiles | null = Platform.OS === 'web' ? null : {
  async write(name, bytes) {
    const { Directory, File, Paths } = await import('expo-file-system')
    new Directory(Paths.document, folder).create({ idempotent: true, intermediates: true })
    const file = new File(Paths.document, folder, name)
    if (file.exists) file.delete()
    file.create()
    file.write(bytes)
  },
  async uri(name) {
    const { File, Paths } = await import('expo-file-system')
    return new File(Paths.document, folder, name).uri
  },
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Reads well when shared, and differs for two Rides on one day. */
export function fitFileName(finishedAtMs: number): string {
  const d = new Date(finishedAtMs)
  return `badDogBikes-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.fit`
}

/** The file first, then the entry, so an entry never points at a missing file. Returns false if the entry could not be saved; never throws. */
export async function saveRide(entry: RideEntry, recording?: RideRecording, files: RideFiles | null = deviceFiles): Promise<boolean> {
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
  try {
    await AsyncStorage.setItem(keyPrefix + entry.id, JSON.stringify({ ...entry, fitFile }))
    return true
  } catch {
    return false
  }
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

/** Saves a finished Ride as it ends, and says so if it could not be kept. The summary opens either way. */
export async function keepRide(entry: RideEntry, recording?: RideRecording): Promise<void> {
  if (await saveRide(entry, recording)) return
  Alert.alert('Ride not saved', 'This Ride could not be added to your Ride history. Your Rep is kept.')
}

export const recordTraining = (ride: RideResult, report: RideReport) => keepRide(trainingEntry(ride, report, Date.now()), ride.recording)
export const recordRace = (race: RaceResult, report: Earnings) => keepRide(raceEntry(race, report, Date.now()), race.recording)
export const recordRoute = (layout: SummaryRoute, end: RouteRideEnd, report: RouteReport) => keepRide(routeEntry(layout, end, report, Date.now()), end.recording)
export const recordRamp = (ride: RampRide, earnings: Earnings, currentFtp: number) => keepRide(rampEntry(ride, earnings, currentFtp, Date.now()), ride.recording)
