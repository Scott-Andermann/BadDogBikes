import AsyncStorage from '@react-native-async-storage/async-storage'
import { item } from '../progression/catalog'
import { checkBackup, checkBackupFile, createBackup, maxBackupBytes, restoreBackup, type Backup } from './backup'
import { applyRace, applyRampTest, applyRide, applyRouteRide, equip, grantRep, newProfile, pickOffer, setChainGoal, setFtp, type Profile, type RaceResult, type RampRide, type RideResult, type RouteResult } from './profile'
import { keyPrefix, loadRides, raceEntry, rampEntry, routeEntry, saveRide, trainingEntry, type RideEntry, type RideFiles } from './rideHistory'
import { loadProfile, profileKey, saveProfile } from './storage'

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
  })
})

/** Everything stored: the profile and every Ride, as raw text. */
const stored = async () => Object.fromEntries(await AsyncStorage.multiGet((await AsyncStorage.getAllKeys()).filter((key) => key === profileKey || key.startsWith(keyPrefix))))

/** A progress the rider has that no backup in these tests contains. */
async function currentProgress() {
  const { files } = fakeFiles()
  await saveProfile({ ...newProfile(), rep: 77, ftp: 199, ftpSource: 'entered' })
  await saveRide(realRides().ramp, undefined, files)
  return stored()
}

/** What the Settings panel does with a file: check it, and only a file that passes is restored. */
async function choose(text: string) {
  const result = checkBackup(text)
  return result.ok ? restoreBackup(result.backup, { pendingSaves: settled, files: null }) : result
}

const goodBackup = async () => {
  await saveProfile(playedProfile())
  await saveRide(realRides().training, undefined, fakeFiles().files)
  const text = (await made()).text
  await AsyncStorage.clear()
  return text
}
/** The backup text with one change deep inside it. */
const edited = (text: string, change: (backup: any) => void) => {
  const backup = JSON.parse(text)
  change(backup)
  return JSON.stringify(backup)
}

describe('a file that is not a good backup', () => {
  it('says a backup from a newer version is newer, and changes nothing', async () => {
    const file = edited(await goodBackup(), (backup) => { backup.version = 2 })
    const before = await currentProgress()
    expect(await choose(file)).toEqual({ ok: false, message: expect.stringMatching(/newer version.*update/i) })
    expect(await stored()).toEqual(before)
  })

  it('refuses a file over the size limit without reading it', async () => {
    const before = await currentProgress()
    const read = jest.fn(async () => '{}')
    expect(await checkBackupFile({ size: maxBackupBytes + 1, text: read })).toEqual({ ok: false, message: expect.stringMatching(/too big/i) })
    expect(read).not.toHaveBeenCalled()
    expect(await stored()).toEqual(before)
  })

  it('reads a file within the limit', async () => {
    const text = await goodBackup()
    expect(await checkBackupFile({ size: text.length, text: async () => text })).toMatchObject({ ok: true })
  })

  it.each([
    ['text that is not JSON', () => 'not json at all'],
    ['a file cut short', (text: string) => text.slice(0, text.length - 40)],
    ['JSON of another app', () => JSON.stringify({ hello: 'world' })],
    ['a list', () => '[]'],
    ['no version', (text: string) => edited(text, (b) => { delete b.version })],
    ['Rep that is not a number', (text: string) => edited(text, (b) => { b.profile.rep = '9000' })],
    ['Rep that is infinite', (text: string) => text.replace(/"rep":\d+/, '"rep":1e999')],
    ['Rep below zero', (text: string) => edited(text, (b) => { b.profile.rep = -1 })],
    ['an FTP outside what the app allows', (text: string) => edited(text, (b) => { b.profile.ftp = 5000 })],
    ['a rider weight of NaN text', (text: string) => edited(text, (b) => { b.profile.riderKg = 'heavy' })],
    ['an impossible Chain day', (text: string) => edited(text, (b) => { b.profile.chain = { length: 3, lastRideDay: '2026-02-31', week: null } })],
    ['a Dog in the Bike slot', (text: string) => edited(text, (b) => { b.profile.rig.bike = 'terrier' })],
    ['an item the app does not have', (text: string) => edited(text, (b) => { b.profile.owned.push('golden-saddle') })],
    ['an item missing from the Rig', (text: string) => edited(text, (b) => { b.profile.rig.dog = 'cat' })],
    ['an unknown item in an Offer', (text: string) => edited(text, (b) => { b.profile.pendingOffers = [{ rank: 2, itemIds: ['golden-saddle'] }] })],
    ['a Region that is not a Region', (text: string) => edited(text, (b) => { b.profile.depths = { Threshold: 1, Endurance: 1 } })],
    ['a best time under __proto__', (text: string) => text.replace('"routeBests":{', '"routeBests":{"__proto__":5,')],
    ['a Ride that is not an object', (text: string) => edited(text, (b) => { b.rides.push(7) })],
    ['a Ride of an unknown kind', (text: string) => edited(text, (b) => { b.rides[0].kind = 'swim' })],
    ['two Rides with the same id', (text: string) => edited(text, (b) => { b.rides.push({ ...b.rides[0] }) })],
    ['a Ride id that differs from its finish time', (text: string) => edited(text, (b) => { b.rides[0].id += 1 })],
    ['a Ride finish time that is not a whole number', (text: string) => edited(text, (b) => { b.rides[0].finishedAtMs = b.rides[0].id = 1.5 })],
    ['a FIT file name that points elsewhere', (text: string) => edited(text, (b) => { b.rides[0].fitFile = '../../etc/passwd' })],
    ['a Ride summary that would crash the history screen', (text: string) => edited(text, (b) => { delete b.rides[0].summary.report.rep })],
    ['a Race summary with nobody in the standings', (text: string) => edited(text, (b) => { b.rides.push(raceWithStandings(b, [])) })],
  ])('turns away %s and leaves progress alone', async (_what, damage) => {
    const file = damage(await goodBackup(), 0)
    const before = await currentProgress()
    const result = await choose(file)
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/not changed/i) })
    expect(await stored()).toEqual(before)
  })
})

/** The first Ride's slot in a copy of the backup, as a Race with the given standings. */
function raceWithStandings(backup: any, standings: unknown[]) {
  const { race } = realRides()
  return JSON.parse(JSON.stringify({ ...race, id: 5, finishedAtMs: 5, summary: { ...race.summary, race: { ...race.summary!.race, standings } } }))
}
