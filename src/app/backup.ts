// A backup of progress: the profile and the Ride history, as one JSON file the rider keeps. Everything in a file is untrusted until `checkBackup` has built new values from it.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Invalid, literal, object, timestamp, type Parse } from './backupParse'
import { fitFilePattern, parseEntry, parseProfile, parseRides } from './backupSchema'
import { deviceFiles } from './deviceFiles'
import type { Profile } from './profile'
import { chartFileName } from './rideChart'
import {
  cancelRemoval,
  changeRides,
  expectRemoval,
  keyPrefix,
  loadRides,
  lockingFiles,
  removeFiles,
  type RideEntry,
  type RideFiles,
} from './rideHistory'
import { profileKey } from './storage'

const marker = 'bad-dog-bikes-backup'
const currentVersion = 1
/** More than a browser can keep for a site, so a backup the app makes always fits, while a file far bigger than any is still refused unread. */
export const maxBackupBytes = 16 * 1024 * 1024

export type Backup = {
  app: typeof marker
  version: 1
  exportedAt: string
  profile: Profile
  rides: RideEntry[]
}

const parseBackup: Parse<Backup> = object({
  app: literal(marker),
  version: literal(currentVersion),
  exportedAt: timestamp,
  profile: parseProfile,
  rides: parseRides,
})

export type Preview = { exportedAt: string; rep: number; rides: number }
export type Checked =
  { ok: true; backup: Backup; preview: Preview } | { ok: false; message: string }

const untouched = 'Your progress was not changed.'

const tooBig: Checked = {
  ok: false,
  message: `That file is too big to be a Bad Dog Bikes backup. ${untouched} Choose the backup file you downloaded from Settings.`,
}

export function checkBackup(content: string): Checked {
  if (content.length > maxBackupBytes) return tooBig
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch {
    return {
      ok: false,
      message: `That file is not a Bad Dog Bikes backup. ${untouched} Choose the .json file you downloaded from Settings.`,
    }
  }
  const version =
    typeof data === 'object' && data !== null ? (data as { app?: unknown; version?: unknown }) : {}
  if (
    version.app === marker &&
    typeof version.version === 'number' &&
    version.version > currentVersion
  ) {
    return {
      ok: false,
      message: `That backup was made by a newer version of Bad Dog Bikes. ${untouched} Update the app, then choose it again.`,
    }
  }
  try {
    const backup = parseBackup(data, 'backup')
    return {
      ok: true,
      backup,
      preview: {
        exportedAt: backup.exportedAt,
        rep: backup.profile.rep,
        rides: backup.rides.length,
      },
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error
    return {
      ok: false,
      message: `That file is damaged or has been changed (${error.path}). ${untouched} Download a new backup and choose that one.`,
    }
  }
}

/** Looks at the size before reading a byte, so a huge file never gets into memory. */
export async function checkBackupFile(file: {
  size: number
  text(): Promise<string>
}): Promise<Checked> {
  if (file.size > maxBackupBytes) return tooBig
  try {
    return checkBackup(await file.text())
  } catch {
    return { ok: false, message: `That file could not be read. ${untouched} Choose it again.` }
  }
}

export type MadeBackup =
  | {
      ok: true
      fileName: string
      text: string
      /** Rides that could not be put in the file. */ leftOut: number
    }
  | { ok: false; message: string }

const pad = (n: number) => String(n).padStart(2, '0')

const rideKeys = async () =>
  (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(keyPrefix))

/** The stored Rides a backup can hold, and how many are stored at all, including any too damaged for the history screen to show. */
async function rideStore(): Promise<{ total: number; rides: RideEntry[] }> {
  const total = (await rideKeys()).length
  const ids = new Set<number>()
  const rides = (await loadRides()).filter((ride) => {
    try {
      parseEntry(ride, 'ride')
    } catch {
      return false
    }
    if (ids.has(ride.id)) return false
    ids.add(ride.id)
    return true
  })
  return { total, rides }
}

/** For the warning before a restore: what it replaces, and how much of that no backup could bring back. */
export async function storedRides(): Promise<{ total: number; unreadable: number }> {
  const { total, rides } = await rideStore()
  return { total, unreadable: total - rides.length }
}

/**
 * `profile` is the one on screen, never a copy read back from storage: a save that failed would leave that stale, and data that
 * cannot be read would come back blank. A Ride the checker cannot accept is left out and counted, so one bad entry never blocks the rest.
 */
export async function createBackup(profile: Profile, now: Date = new Date()): Promise<MadeBackup> {
  try {
    const { total, rides } = await rideStore()
    const backup: Backup = {
      app: marker,
      version: currentVersion,
      exportedAt: now.toISOString(),
      profile,
      rides,
    }
    const content = JSON.stringify(backup)
    if (!checkBackup(content).ok)
      return {
        ok: false,
        message: 'Your progress could not be turned into a backup. Nothing was downloaded.',
      }
    return {
      ok: true,
      fileName: `badDogBikes-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`,
      text: content,
      leftOut: total - rides.length,
    }
  } catch {
    return {
      ok: false,
      message: 'Your progress could not be read, so no backup was made. Try again.',
    }
  }
}

export type Restored = { ok: true; profile: Profile } | { ok: false; message: string }

type Snapshot = { profile: string | null; rides: Map<string, string> }

async function snapshot(): Promise<Snapshot> {
  const keys = await rideKeys()
  const pairs = await AsyncStorage.multiGet(keys)
  return {
    profile: await AsyncStorage.getItem(profileKey),
    rides: new Map(pairs.flatMap(([key, raw]) => (raw === null ? [] : [[key, raw] as const]))),
  }
}

/** Puts back exactly what was there. Returns false if even that failed. */
async function rollBack(before: Snapshot): Promise<boolean> {
  try {
    const added = (await rideKeys()).filter((key) => !before.rides.has(key))
    if (added.length > 0) await AsyncStorage.multiRemove(added)
    const writeRides = async () => {
      if (before.rides.size > 0) await AsyncStorage.multiSet([...before.rides])
    }
    try {
      await writeRides()
    } catch {
      // Storage is too full to write the old Rides over the bigger new ones. Free the changed ones first: they are all in the copy.
      const changed = (await AsyncStorage.multiGet([...before.rides.keys()])).flatMap(
        ([key, raw]) => (raw !== null && raw !== before.rides.get(key) ? [key] : []),
      )
      if (changed.length > 0) await AsyncStorage.multiRemove(changed)
      await writeRides()
    }
    if (before.profile === null) await AsyncStorage.removeItem(profileKey)
    else await AsyncStorage.setItem(profileKey, before.profile)
    return true
  } catch {
    return false
  }
}

const fitFileOf = (raw: string): string | null => {
  try {
    const { fitFile } = JSON.parse(raw) as { fitFile?: unknown }
    return typeof fitFile === 'string' ? fitFile : null
  } catch {
    return null
  }
}

/** How long a restore waits, in all, to hear which FIT files this browser has. */
const lookUpMs = 10_000

/** Which of the files are here. A name is missing from the answer if the lookup failed or ran out of time: that says nothing about the file. */
async function lookUp(names: Set<string>, files: RideFiles): Promise<Map<string, boolean>> {
  const found = new Map<string, boolean>()
  const lookups = [...names].map(async (name) => {
    found.set(name, await files.has(name))
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.allSettled(lookups),
    new Promise((resolve) => {
      timer = setTimeout(resolve, lookUpMs)
    }),
  ])
  clearTimeout(timer)
  return new Map(found)
}

/**
 * A Ride links to a FIT file only if this browser has it: the one the backup names, or the one the same Ride has here now.
 * A lookup with no answer keeps the link, so a browser that is slow to answer never costs a rider a file.
 */
async function withFilesHeld(
  rides: RideEntry[],
  before: Snapshot,
  files: RideFiles | null,
): Promise<RideEntry[]> {
  if (!files) return rides.map((ride) => ({ ...ride, fitFile: null }))
  const candidates = rides.map((ride) => {
    const raw = before.rides.get(keyPrefix + ride.id)
    const here = raw === undefined ? null : fitFileOf(raw)
    return [ride.fitFile, here !== null && fitFilePattern.test(here) ? here : null].filter(
      (name): name is string => name !== null,
    )
  })
  const found = await lookUp(new Set(candidates.flat()), files)
  return rides.map((ride, i) => {
    const names = candidates[i]!
    return {
      ...ride,
      fitFile:
        names.find((name) => found.get(name) === true) ??
        names.find((name) => !found.has(name)) ??
        null,
    }
  })
}

/**
 * Replaces the profile and every Ride with the backup's, or changes nothing. Waits for Rides still being saved, takes a copy of what is stored,
 * writes the profile last, and puts the copy back if any write fails. FIT and chart files of Rides that are gone are deleted only once it has worked.
 */
export async function restoreBackup(
  backup: Backup,
  { pendingSaves, files = deviceFiles }: { pendingSaves: Promise<void>; files?: RideFiles | null },
): Promise<Restored> {
  // Before its turn: a save that fails takes one too.
  await pendingSaves.catch(() => {})
  return (await changeRides(files, () => lockingFiles(() => replaceAll(backup, files)))).restored
}

/** `done` settles once the files of Rides that are gone have been dealt with; the restore itself does not wait for it. */
async function replaceAll(
  backup: Backup,
  files: RideFiles | null,
): Promise<{ restored: Restored; done: Promise<unknown> }> {
  const failed = (message: string) => ({
    restored: { ok: false, message } as const,
    done: Promise.resolve(),
  })
  let before: Snapshot
  try {
    before = await snapshot()
  } catch {
    return failed(
      `Your current progress could not be read, so nothing was restored. ${untouched} Try again.`,
    )
  }

  const rides = await withFilesHeld(backup.rides, before, files)
  const writes: [string, string][] = rides.map((ride) => [
    keyPrefix + ride.id,
    JSON.stringify(ride),
  ])
  const wanted = new Set(writes.map(([key]) => key))
  const gone = [...before.rides.keys()].filter((key) => !wanted.has(key))
  const kept = new Set(rides.map((ride) => ride.fitFile))
  const unwanted = files
    ? [
        ...[...before.rides.values()]
          .flatMap((raw) => fitFileOf(raw) ?? [])
          .filter((name) => !kept.has(name)),
        ...gone.map((key) => chartFileName(Number(key.slice(keyPrefix.length)))),
      ]
    : []
  if (unwanted.length > 0) await expectRemoval(unwanted)
  try {
    if (gone.length > 0) await AsyncStorage.multiRemove(gone)
    if (writes.length > 0) await AsyncStorage.multiSet(writes)
    await AsyncStorage.setItem(profileKey, JSON.stringify(backup.profile))
  } catch {
    const restored = await rollBack(before)
    if (restored && unwanted.length > 0) await cancelRemoval(unwanted)
    return failed(
      restored
        ? `The browser has no room to keep this backup, so it was not restored. ${untouched} Free up space for this site, then try again.`
        : 'The browser stopped part way through restoring, and your progress could not be put back. Choose the same backup file and restore it again.',
    )
  }

  // Started but not waited for: the restore is done, and a file that will not go is tried again at the next launch.
  const { done } = await removeFiles(unwanted, files)
  return { restored: { ok: true, profile: backup.profile }, done }
}
