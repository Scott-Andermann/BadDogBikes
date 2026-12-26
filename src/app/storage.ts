import AsyncStorage from '@react-native-async-storage/async-storage'
import type { TrainerDevice } from '../core/trainer-link'
import { newProfile, restoreProfile, type Profile } from './profile'

export const profileKey = 'badDogBikes.profile.v1'

export async function loadProfile(): Promise<Profile> {
  try {
    const raw = await AsyncStorage.getItem(profileKey)
    if (!raw) return newProfile()
    const parsed = JSON.parse(raw) as Profile
    return parsed.version === 1 ? restoreProfile(parsed) : newProfile()
  } catch {
    return newProfile()
  }
}

export const saveProfile = (profile: Profile): Promise<void> => AsyncStorage.setItem(profileKey, JSON.stringify(profile))

export function localDay(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return dayOf(d)
}

/** The date in local time, as 2026-12-25. */
export function dayOf(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const trainerKey = 'badDogBikes.trainer.v1'

export async function loadRememberedTrainer(): Promise<TrainerDevice | undefined> {
  try {
    const raw = await AsyncStorage.getItem(trainerKey)
    if (!raw) return
    const value = JSON.parse(raw) as Partial<TrainerDevice> | null
    if (typeof value?.id === 'string' && value.id && typeof value.name === 'string') {
      return { id: value.id, name: value.name }
    }
  } catch {
    return undefined
  }
}

export const rememberTrainer = (device: TrainerDevice): Promise<void> =>
  AsyncStorage.setItem(trainerKey, JSON.stringify(device))

type Persistable = { storage?: { persist?: () => Promise<boolean> } }
const asked = new WeakSet<object>()

/** Asks the browser not to clear this site's storage when space runs short. Once, in the background; a no, or a browser without it, changes nothing. */
export function askBrowserToKeepStorage(browser: Persistable | undefined = globalThis.navigator as Persistable | undefined): void {
  if (!browser || asked.has(browser)) return
  asked.add(browser)
  try {
    void browser.storage?.persist?.().catch(() => {})
  } catch {
    // Nothing to do: the progress is still saved.
  }
}
