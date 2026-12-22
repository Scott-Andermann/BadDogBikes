import AsyncStorage from '@react-native-async-storage/async-storage'
import { item } from '../progression/catalog'
import { checkBackup, createBackup, restoreBackup, type Backup } from './backup'
import { applyRace, applyRampTest, applyRide, applyRouteRide, equip, grantRep, newProfile, pickOffer, setChainGoal, setFtp, type Profile, type RaceResult, type RampRide, type RideResult, type RouteResult } from './profile'
import { keyPrefix, loadRides, raceEntry, rampEntry, routeEntry, saveRide, trainingEntry, type RideEntry, type RideFiles } from './rideHistory'
import { loadProfile, saveProfile } from './storage'

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

const settled = Promise.resolve()
const noon = new Date('2026-12-22T17:00:00Z')

/** A profile the app itself made: Rep earned, an Offer picked and equipped, a Chain goal, a tested FTP, a best time. */
function playedProfile(): Profile {
  let profile = grantRep(newProfile(), 5_000)
  const pick = profile.pendingOffers[0]!.itemIds[0]!
  profile = equip(pickOffer(profile, pick), item(pick).slot, pick)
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

const day = '2026-12-22'
const at = (hour: number) => Date.UTC(2026, 11, 20, hour)

function fakeFiles(names: string[] = []) {
  const kept = new Map<string, Uint8Array>(names.map((name) => [name, new Uint8Array([1])]))
  const files: RideFiles = {
    write: async (name, bytes) => { kept.set(name, bytes) },
    uri: async (name) => name,
    read: async (name) => kept.get(name)!,
    has: async (name) => kept.has(name),
    remove: async (name) => { kept.delete(name) },
  }
  return { files, kept }
}
const recording = { startedAtMs: at(7), samples: [150, 160].map((powerWatts, i) => ({ timestampMs: at(7) + i * 1000, powerWatts, cadenceRpm: 90 })), pauses: [] }

/** One Ride of every kind, made the way the app makes them, with the reports the app works out. */
function realRides() {
  const base = playedProfile()
  const common = { shieldUsed: false, bumped: false, isBoss: false, raceWon: false, bonusRep: 0, repMultiplier: 1 }
  const training: RideResult = {
    type: 'Threshold', repScale: 1.25, minutesRidden: 31.5, forfeited: false, trainerActiveSeconds: 1890, trainerDistanceMeters: 15_200, virtualDistanceMeters: 15_900,
    records: [
      { ...common, passed: true, grade: 'Cyan', streak: 1, streakCap: 2, bonusRep: 5 },
      { ...common, passed: true, grade: 'Gold', paidGrade: 'Magenta', streak: 2, isBoss: true, raceWon: true, bumped: true, streakCap: 2 },
      { ...common, passed: false, grade: 'Grey', streak: 0, shieldUsed: true },
    ],
  }
  const trained = applyRide(base, training, day)
  const race: RaceResult = {
    track: 'furnace', laps: 2, lapMeters: 4200.5, lapTimes: [301.2, 296.8], finished: true, place: 2, seconds: 598, warmupSeconds: 120, cardsEnabled: true, cardsPlayed: 3,
    standings: [{ name: 'Rex', you: false, seconds: 590.1, meters: 8401 }, { name: 'You', you: true, seconds: 598, meters: 8401, penaltySeconds: 2.5 }],
  }
  const raced = applyRace(trained.profile, race, day)
  const road: RouteResult = { routeId: 'route-gone', laps: 2, lapTimes: [410, 400.5], minutesRidden: 14, finishSeconds: 810.5, lengthMeters: 5000, climbMeters: 80 }
  const routed = applyRouteRide(raced.profile, road, day)
  const ramp: RampRide = { minutesRidden: 9.5, ftp: 290, bestMinuteWatts: 305, trainerActiveSeconds: 570 }
  const rampTest = applyRampTest(routed.profile, ramp, day)
  const trap = { id: 'trap-1', brakeMeters: 100, cornerMeters: 160, exitMeters: 175, targetKmh: 22 }
  return {
    training: trainingEntry({ ...training, recording }, trained.report, at(8)),
    race: raceEntry(race, raced.report, at(9)),
    route: routeEntry({ name: 'Old Road', traps: [trap] }, {
      result: road, ridingSeconds: 800,
      traps: [{ index: 0, cleared: false, spill: 'fishtail', speedKmh: 30.2, at: 120.5 }, { index: 1, cleared: true, spill: null, speedKmh: 20, at: 300 }],
    }, routed.report, at(10)),
    ramp: rampEntry(ramp, rampTest.earnings, 250, at(11)),
  }
}

describe('a backup of the Ride history', () => {
  it('brings back a Ride of every kind with its summary, and only keeps a FIT file this browser still has', async () => {
    const { files, kept } = fakeFiles()
    const rides = realRides()
    await saveRide(rides.training, recording, files)
    for (const entry of [rides.race, rides.route, rides.ramp]) await saveRide(entry, undefined, files)
    const before = await loadRides()
    const fitName = before.find((entry) => entry.kind === 'training')!.fitFile!
    expect(before.map((entry) => entry.kind).sort()).toEqual(['race', 'ramp', 'route', 'training'])

    const file = await made()
    await AsyncStorage.clear()

    kept.delete(fitName)
    expect(await restoreBackup(checked(file.text), { pendingSaves: settled, files })).toMatchObject({ ok: true })
    const after = await loadRides()
    expect(after.map((entry) => entry.fitFile)).toEqual(before.map((entry) => (entry.kind === 'training' ? null : entry.fitFile)))
    expect(after.map((entry) => ({ ...entry, fitFile: null }))).toEqual(before.map((entry) => ({ ...entry, fitFile: null })))
    expect(keyPrefix).toBeTruthy()
  })
})
