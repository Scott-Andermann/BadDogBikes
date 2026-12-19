import AsyncStorage from '@react-native-async-storage/async-storage'
import { newProfile, restoreProfile, type Profile } from './profile'

const key = 'badDogBikes.profile.v1'

export async function loadProfile(): Promise<Profile> {
  try {
    const raw = await AsyncStorage.getItem(key)
    if (!raw) return newProfile()
    const parsed = JSON.parse(raw) as Profile
    return parsed.version === 1 ? restoreProfile(parsed) : newProfile()
  } catch {
    return newProfile()
  }
}

export const saveProfile = (profile: Profile): Promise<void> => AsyncStorage.setItem(key, JSON.stringify(profile))

export function localDay(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
