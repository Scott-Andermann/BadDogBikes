import AsyncStorage from '@react-native-async-storage/async-storage'
import { checkBackup, createBackup, restoreBackup, type Backup } from './backup'
import { equip, grantRep, newProfile, pickOffer, setChainGoal, setFtp, type Profile } from './profile'
import { loadProfile, saveProfile } from './storage'

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

const settled = Promise.resolve()
const noon = new Date('2026-12-22T17:00:00Z')

/** A profile the app itself made: Rep earned, an Offer picked and equipped, a Chain goal, a tested FTP, a best time. */
function playedProfile(): Profile {
  let profile = grantRep(newProfile(), 5_000)
  const pick = profile.pendingOffers[0]!.itemIds.find((id) => id !== 'x')!
  profile = pickOffer(profile, pick)
  profile = equip(profile, 'bike', profile.owned.includes(pick) ? pick : null)
  profile = setChainGoal(profile, 5, '2026-12-22')
  profile = setFtp(profile, 287, 'tested')
  return { ...profile, ftpTested: true, rideCount: 14, riderKg: 68.5, depths: { Threshold: 4, Endurance: 2, 'VO2 Max': 1 }, routeBests: { 'route-gone': 612.5 }, voiceCards: true, trapVolume: 0.4, lapTimeDisplay: 'personalBest' }
}

const made = async () => {
  const result = await createBackup(noon)
  if (!result.ok) throw new Error(result.message)
  return result
}
const checked = (text: string): Backup => {
  const result = checkBackup(text)
  if (!result.ok) throw new Error(result.message)
  return result.backup
}

beforeEach(() => AsyncStorage.clear())

describe('a backup of the profile', () => {
  it('restores the Rep, Rig, FTP and settings it was made from, after the site data is cleared', async () => {
    const profile = playedProfile()
    await saveProfile(profile)
    const file = await made()

    await AsyncStorage.clear()
    expect(await loadProfile()).toEqual(newProfile())

    const result = await restoreBackup(checked(file.text), { pendingSaves: settled, files: null })
    expect(result).toEqual({ ok: true, profile })
    expect(await loadProfile()).toEqual(profile)
  })
})
