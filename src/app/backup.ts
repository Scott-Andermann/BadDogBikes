// A backup of progress: the profile and the Ride history, as one JSON file the rider keeps. Everything in a file is untrusted until `checkBackup` has built new values from it.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { array, Invalid, literal, object, text, timestamp, type Parse } from './backupParse'
import { parseEntry, parseProfile } from './backupSchema'
import { deviceFiles } from './deviceFiles'
import type { Profile } from './profile'
import { keyPrefix, loadRides, type RideEntry, type RideFiles } from './rideHistory'
import { loadProfile } from './storage'

const marker = 'bad-dog-bikes-backup'
const currentVersion = 1
/** A real backup is a few hundred KB; this leaves room for years of Rides. */
export const maxBackupBytes = 4 * 1024 * 1024
const maxRides = 5000

export type Backup = { app: typeof marker; version: 1; exportedAt: string; profile: Profile; rides: RideEntry[] }

const profileKey = 'badDogBikes.profile.v1'

const parseBackup: Parse<Backup> = object({
  app: literal(marker),
  version: literal(currentVersion),
  exportedAt: timestamp,
  profile: parseProfile,
  rides: array(parseEntry, maxRides),
})

export type Preview = { exportedAt: string; rep: number; rides: number }
export type Checked = { ok: true; backup: Backup; preview: Preview } | { ok: false; message: string }

const untouched = 'Your progress was not changed.'

export function checkBackup(content: string): Checked {
  if (content.length > maxBackupBytes) return { ok: false, message: `That file is too big to be a Bad Dog Bikes backup. ${untouched} Choose the backup file you downloaded from Settings.` }
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch {
    return { ok: false, message: `That file is not a Bad Dog Bikes backup. ${untouched} Choose the .json file you downloaded from Settings.` }
  }
  try {
    const backup = parseBackup(data, 'backup')
    return { ok: true, backup, preview: { exportedAt: backup.exportedAt, rep: backup.profile.rep, rides: backup.rides.length } }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error
    return { ok: false, message: `That file is damaged or has been changed (${error.path}). ${untouched} Download a new backup and choose that one.` }
  }
}

export type MadeBackup = { ok: true; fileName: string; text: string } | { ok: false; message: string }

const pad = (n: number) => String(n).padStart(2, '0')

/** What the app would load now, so progress saved by an older version is already in today's shape. */
export async function createBackup(now: Date = new Date()): Promise<MadeBackup> {
  try {
    const backup: Backup = { app: marker, version: currentVersion, exportedAt: now.toISOString(), profile: await loadProfile(), rides: await loadRides() }
    const content = JSON.stringify(backup)
    const result = checkBackup(content)
    if (!result.ok) return { ok: false, message: 'Your progress could not be turned into a backup. Nothing was downloaded.' }
    return { ok: true, fileName: `badDogBikes-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`, text: content }
  } catch {
    return { ok: false, message: 'Your progress could not be read, so no backup was made. Try again.' }
  }
}

export type Restored = { ok: true; profile: Profile } | { ok: false; message: string }

export async function restoreBackup(backup: Backup, { pendingSaves, files = deviceFiles }: { pendingSaves: Promise<void>; files?: RideFiles | null }): Promise<Restored> {
  await pendingSaves
  await AsyncStorage.multiSet([[profileKey, JSON.stringify(backup.profile)]])
  return { ok: true, profile: backup.profile }
}

void text
void keyPrefix
