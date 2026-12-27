import AsyncStorage from '@react-native-async-storage/async-storage'
import { catalog, item } from '../progression/catalog'
import { describeRide } from './rideHistoryRow'
import { raceCourses } from './raceCourse'
import { maxLaps, routes } from '../race/routes'
import {
  checkBackup,
  checkBackupFile,
  createBackup,
  maxBackupBytes,
  restoreBackup,
  storedRides,
  type Backup,
} from './backup'
import {
  applyRace,
  applyRampTest,
  applyRide,
  applyRouteRide,
  equip,
  grantRep,
  newProfile,
  pickOffer,
  setChainGoal,
  setFtp,
  type Profile,
  type RaceResult,
  type RampRide,
  type RideResult,
  type RouteResult,
} from './profile'
import {
  deleteRide,
  fillInPeaks,
  keyPrefix,
  loadRides,
  raceEntry,
  rampEntry,
  retryFileRemovals,
  routeEntry,
  saveRide,
  stopFillingInPeaks,
  trainingEntry,
  type RideEntry,
  type RideFiles,
} from './rideHistory'
import { loadProfile, localDay, profileKey, saveProfile } from './storage'
import { chartFileName } from './rideChart'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const settled = Promise.resolve()
const noon = new Date('2026-12-22T17:00:00Z')

/** A profile the app itself made: Rep earned, an Offer picked and equipped, a Chain goal, a tested FTP, a best time. */
function playedProfile(): Profile {
  let profile = grantRep(newProfile(), 5_000)
  const pick = profile.pendingOffers[0]!.itemIds[0]!
  profile = equip(pickOffer(profile, pick), item(pick).slot, pick)
  profile = setChainGoal(profile, 5, '2026-12-22')
  profile = setFtp(profile, 287, 'tested')
  return {
    ...profile,
    ftpTested: true,
    rideCount: 14,
    riderKg: 68.5,
    depths: { Threshold: 4, Endurance: 2, 'VO2 Max': 1 },
    routeBests: { 'route-gone': 612.5 },
    voiceCards: true,
    trapVolume: 0.4,
    lapTimeDisplay: 'personalBest',
  }
}

const made = async () => {
  const result = await createBackup(await loadProfile(), noon)
  if (!result.ok) throw new Error(result.message)
  return result
}
const checked = (text: string): Backup => {
  const result = checkBackup(text)
  if (!result.ok) throw new Error(result.message)
  return result.backup
}

beforeEach(() => AsyncStorage.clear())
afterEach(() => stopFillingInPeaks())

/** Waits for work a restore leaves running. */
async function until(done: () => boolean | Promise<boolean>) {
  for (let i = 0; i < 100; i++) {
    if (await done()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('It never happened.')
}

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

  it('takes a backup from before the braking settings, with both off', async () => {
    const file = edited((await made()).text, (b) => {
      delete b.profile.brakePrompts
      delete b.profile.brakeOnEase
    })
    await restoreBackup(checked(file), { pendingSaves: settled, files: null })
    expect(await loadProfile()).toMatchObject({ brakePrompts: false, brakeOnEase: false })
  })
})

const day = '2026-12-22'
const at = (hour: number) => Date.UTC(2026, 11, 20, hour)

function fakeFiles(names: string[] = []) {
  const kept = new Map<string, Uint8Array>(names.map((name) => [name, new Uint8Array([1])]))
  const files: RideFiles = {
    write: async (name, bytes) => {
      kept.set(name, bytes)
    },
    uri: async (name) => name,
    read: async (name) => kept.get(name)!,
    has: async (name) => kept.has(name),
    remove: async (name) => {
      kept.delete(name)
    },
  }
  return { files, kept }
}
const recording = {
  startedAtMs: at(7),
  samples: [150, 160].map((powerWatts, i) => ({
    timestampMs: at(7) + i * 1000,
    powerWatts,
    cadenceRpm: 90,
  })),
  pauses: [],
}

/** One Ride of every kind, made the way the app makes them, with the reports the app works out. */
function realRides() {
  const base = playedProfile()
  const common = {
    shieldUsed: false,
    bumped: false,
    isBoss: false,
    raceWon: false,
    bonusRep: 0,
    repMultiplier: 1,
  }
  const training: RideResult = {
    type: 'Threshold',
    repScale: 1.25,
    minutesRidden: 31.5,
    forfeited: false,
    trainerActiveSeconds: 1890,
    trainerDistanceMeters: 15_200,
    virtualDistanceMeters: 15_900,
    records: [
      { ...common, passed: true, grade: 'Cyan', streak: 1, streakCap: 2, bonusRep: 5 },
      {
        ...common,
        passed: true,
        grade: 'Gold',
        paidGrade: 'Magenta',
        streak: 2,
        isBoss: true,
        raceWon: true,
        bumped: true,
        streakCap: 2,
      },
      { ...common, passed: false, grade: 'Grey', streak: 0, shieldUsed: true },
    ],
  }
  const trained = applyRide(base, training, day)
  const race: RaceResult = {
    track: 'furnace',
    laps: 2,
    lapMeters: 4200.5,
    lapTimes: [301.2, 296.8],
    finished: true,
    place: 2,
    seconds: 598,
    warmupSeconds: 120,
    cardsEnabled: true,
    cardsPlayed: 3,
    standings: [
      { name: 'Rex', you: false, seconds: 590.1, meters: 8401 },
      { name: 'You', you: true, seconds: 598, meters: 8401, penaltySeconds: 2.5 },
    ],
  }
  const raced = applyRace(trained.profile, race, day)
  const road: RouteResult = {
    routeId: 'route-gone',
    laps: 2,
    lapTimes: [410, 400.5],
    minutesRidden: 14,
    finishSeconds: 810.5,
    lengthMeters: 5000,
    climbMeters: 80,
  }
  const routed = applyRouteRide(raced.profile, road, day)
  const ramp: RampRide = {
    minutesRidden: 9.5,
    ftp: 290,
    bestMinuteWatts: 305,
    trainerActiveSeconds: 570,
  }
  const rampTest = applyRampTest(routed.profile, ramp, day)
  const trap = { id: 'trap-1', brakeMeters: 100, cornerMeters: 160, exitMeters: 175, targetKmh: 22 }
  return {
    training: trainingEntry({ ...training, recording }, trained.report, at(8)),
    trial: routeEntry(
      { name: 'Old Road', traps: [trap] },
      {
        result: {
          ...road,
          finishSeconds: null,
          timeTrial: { finished: true, bestLapSeconds: 400.5, attempts: 2 },
        },
        traps: [],
      },
      routed.report,
      at(12),
    ),
    race: raceEntry(race, raced.report, at(9)),
    route: routeEntry(
      { name: 'Old Road', traps: [trap] },
      {
        result: road,
        ridingSeconds: 800,
        traps: [
          { index: 0, cleared: false, spill: 'fishtail', speedKmh: 30.2, at: 120.5 },
          { index: 1, cleared: true, spill: null, speedKmh: 20, at: 300 },
        ],
      },
      routed.report,
      at(10),
    ),
    ramp: rampEntry(ramp, rampTest.earnings, 250, at(11)),
  }
}

describe('a backup of the Ride history', () => {
  it('brings back a Ride of every kind with its summary, and only keeps a FIT file this browser still has', async () => {
    const { files, kept } = fakeFiles()
    const rides = realRides()
    await saveRide(rides.training, recording, files)
    for (const entry of [rides.race, rides.route, rides.trial, rides.ramp])
      await saveRide(entry, undefined, files)
    const before = await loadRides()
    const fitName = before.find((entry) => entry.kind === 'training')!.fitFile!
    expect(before.map((entry) => entry.kind).sort()).toEqual([
      'race',
      'ramp',
      'route',
      'route',
      'training',
    ])

    const file = await made()
    await AsyncStorage.clear()

    kept.delete(fitName)
    expect(await restoreBackup(checked(file.text), { pendingSaves: settled, files })).toMatchObject(
      { ok: true },
    )
    const after = await loadRides()
    expect(after.map((entry) => entry.fitFile)).toEqual(
      before.map((entry) => (entry.kind === 'training' ? null : entry.fitFile)),
    )
    expect(after.map((entry) => ({ ...entry, fitFile: null }))).toEqual(
      before.map((entry) => ({ ...entry, fitFile: null })),
    )
  })
})

/** Everything stored: the profile and every Ride, as raw text. */
const stored = async () =>
  Object.fromEntries(
    await AsyncStorage.multiGet(
      (await AsyncStorage.getAllKeys()).filter(
        (key) => key === profileKey || key.startsWith(keyPrefix),
      ),
    ),
  )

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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
const edited = (text: string, change: (backup: Loose) => void) => {
  const backup = JSON.parse(text)
  change(backup)
  return JSON.stringify(backup)
}

describe('the difficulty level in a backup', () => {
  it('comes back on the profile and on a Race, and may be missing from an older file', async () => {
    await saveProfile({ ...playedProfile(), raceDifficulty: 7 })
    const rides = realRides()
    const race = rides.race as Extract<RideEntry, { kind: 'race' }>
    await saveRide(
      { ...race, summary: { ...race.summary!, race: { ...race.summary!.race, difficulty: 6 } } },
      undefined,
      null,
    )
    const { text } = await made()
    const backup = checked(text)
    expect(backup.profile.raceDifficulty).toBe(7)
    expect(JSON.stringify(backup.rides)).toContain('"difficulty":6')

    const older = edited(text, (b) => {
      delete b.profile.raceDifficulty
    })
    expect(checked(older).profile.raceDifficulty).toBe(4)
  })

  it.each([['7'], [0], [11], [4.5]])('is refused when it is %p', async (level) => {
    const text = edited((await made()).text, (b) => {
      b.profile.raceDifficulty = level
    })
    expect(checkBackup(text).ok).toBe(false)
  })
})

describe('a file that is not a good backup', () => {
  it('says a backup from a newer version is newer, and changes nothing', async () => {
    const file = edited(await goodBackup(), (backup) => {
      backup.version = 2
    })
    const before = await currentProgress()
    expect(await choose(file)).toEqual({
      ok: false,
      message: expect.stringMatching(/newer version.*update/i),
    })
    expect(await stored()).toEqual(before)
  })

  it('refuses a file over the size limit without reading it', async () => {
    const before = await currentProgress()
    const read = jest.fn(async () => '{}')
    expect(await checkBackupFile({ size: maxBackupBytes + 1, text: read })).toEqual({
      ok: false,
      message: expect.stringMatching(/too big/i),
    })
    expect(read).not.toHaveBeenCalled()
    expect(await stored()).toEqual(before)
  })

  it('reads a file within the limit', async () => {
    const text = await goodBackup()
    expect(await checkBackupFile({ size: text.length, text: async () => text })).toMatchObject({
      ok: true,
    })
  })

  it.each([
    ['text that is not JSON', () => 'not json at all'],
    ['a file cut short', (text: string) => text.slice(0, text.length - 40)],
    ['JSON of another app', () => JSON.stringify({ hello: 'world' })],
    ['a list', () => '[]'],
    [
      'no version',
      (text: string) =>
        edited(text, (b) => {
          delete b.version
        }),
    ],
    [
      'Rep that is not a number',
      (text: string) =>
        edited(text, (b) => {
          b.profile.rep = '9000'
        }),
    ],
    ['Rep that is infinite', (text: string) => text.replace(/"rep":\d+/, '"rep":1e999')],
    [
      'Rep below zero',
      (text: string) =>
        edited(text, (b) => {
          b.profile.rep = -1
        }),
    ],
    [
      'an FTP outside what the app allows',
      (text: string) =>
        edited(text, (b) => {
          b.profile.ftp = 5000
        }),
    ],
    [
      'a rider weight of NaN text',
      (text: string) =>
        edited(text, (b) => {
          b.profile.riderKg = 'heavy'
        }),
    ],
    [
      'an impossible Chain day',
      (text: string) =>
        edited(text, (b) => {
          b.profile.chain = { length: 3, lastRideDay: '2026-02-31', week: null }
        }),
    ],
    [
      'a Dog in the Bike slot',
      (text: string) =>
        edited(text, (b) => {
          b.profile.rig.bike = 'terrier'
        }),
    ],
    [
      'an item the app does not have',
      (text: string) =>
        edited(text, (b) => {
          b.profile.owned.push('golden-saddle')
        }),
    ],
    [
      'a Dog the app does not have',
      (text: string) =>
        edited(text, (b) => {
          b.profile.rig.dog = 'cat'
        }),
    ],
    [
      'an unknown item in an Offer',
      (text: string) =>
        edited(text, (b) => {
          b.profile.pendingOffers = [{ rank: 2, itemIds: ['golden-saddle'] }]
        }),
    ],
    [
      'an Offer with nothing to pick',
      (text: string) =>
        edited(text, (b) => {
          b.profile.pendingOffers = [{ rank: 2, itemIds: [] }]
        }),
    ],
    [
      'an Offer of an item already owned',
      (text: string) =>
        edited(text, (b) => {
          b.profile.pendingOffers = [{ rank: 2, itemIds: [b.profile.owned[0]] }]
        }),
    ],
    [
      'one item in two Offers',
      (text: string) =>
        edited(text, (b) => {
          const { id } = catalog.find((item) => !b.profile.owned.includes(item.id))!
          b.profile.pendingOffers = [
            { rank: 2, itemIds: [id] },
            { rank: 3, itemIds: [id] },
          ]
        }),
    ],
    [
      'a Region that is not a Region',
      (text: string) =>
        edited(text, (b) => {
          b.profile.depths = { Threshold: 1, Endurance: 1 }
        }),
    ],
    [
      'a best time under __proto__',
      (text: string) => text.replace('"routeBests":{', '"routeBests":{"__proto__":5,'),
    ],
    [
      'a Ride that is not an object',
      (text: string) =>
        edited(text, (b) => {
          b.rides.push(7)
        }),
    ],
    [
      'a Ride of an unknown kind',
      (text: string) =>
        edited(text, (b) => {
          b.rides[0].kind = 'swim'
        }),
    ],
    [
      'two Rides with the same id',
      (text: string) =>
        edited(text, (b) => {
          b.rides.push({ ...b.rides[0] })
        }),
    ],
    [
      'a Ride id that differs from its finish time',
      (text: string) =>
        edited(text, (b) => {
          b.rides[0].id += 1
        }),
    ],
    [
      'a Ride finish time that is not a whole number',
      (text: string) =>
        edited(text, (b) => {
          b.rides[0].finishedAtMs = b.rides[0].id = 1.5
        }),
    ],
    [
      'a FIT file name that points elsewhere',
      (text: string) =>
        edited(text, (b) => {
          b.rides[0].fitFile = '../../etc/passwd'
        }),
    ],
    [
      'a Ride summary that would crash the history screen',
      (text: string) =>
        edited(text, (b) => {
          delete b.rides[0].summary.report.rep
        }),
    ],
    [
      'a Race summary with nobody in the standings',
      (text: string) =>
        edited(text, (b) => {
          b.rides.push(raceWithStandings(b, []))
        }),
    ],
  ])('turns away %s and leaves progress alone', async (_what, damage) => {
    const file = damage(await goodBackup())
    const before = await currentProgress()
    const result = await choose(file)
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/not changed/i) })
    expect(await stored()).toEqual(before)
  })
})

/** The first Ride's slot in a copy of the backup, as a Race with the given standings. */
function raceWithStandings(_backup: Loose, standings: unknown[]) {
  const { race } = realRides()
  return JSON.parse(
    JSON.stringify({
      ...race,
      id: 5,
      finishedAtMs: 5,
      summary: { ...race.summary, race: { ...(race.summary as { race: object }).race, standings } },
    }),
  )
}

const undo: (() => void)[] = []
/** The browser refuses the next `times` calls of one storage write. */
function refuse(method: 'setItem' | 'multiSet', times = 1) {
  const storage = AsyncStorage as unknown as Record<string, (...args: unknown[]) => Promise<void>>
  const real = storage[method]!
  let left = times
  storage[method] = async (...args) => {
    if (left-- > 0) throw new Error('quota')
    return real.apply(AsyncStorage, args)
  }
  undo.push(() => {
    storage[method] = real
  })
}

describe('restoring', () => {
  const restore = (
    text: string,
    extra: { pendingSaves?: Promise<void>; files?: RideFiles | null } = {},
  ) => restoreBackup(checked(text), { pendingSaves: settled, files: null, ...extra })

  afterEach(() => {
    while (undo.length > 0) undo.pop()!()
  })

  it('leaves progress as it was when the profile cannot be written, even though the Rides were already replaced', async () => {
    const text = await goodBackup()
    const before = await currentProgress()
    refuse('setItem')
    expect(await restore(text)).toEqual({
      ok: false,
      message: expect.stringMatching(/not restored.*not changed/i),
    })
    expect(await stored()).toEqual(before)
  })

  it('leaves progress as it was when the Rides cannot be written, after the old ones were removed', async () => {
    const text = await goodBackup()
    const before = await currentProgress()
    refuse('multiSet')
    expect(await restore(text)).toMatchObject({ ok: false })
    expect(await stored()).toEqual(before)
  })

  it('says so when the old progress cannot be put back either, so the rider restores again', async () => {
    const text = await goodBackup()
    await currentProgress()
    refuse('setItem', Infinity)
    refuse('multiSet', Infinity)
    expect(await restore(text)).toEqual({
      ok: false,
      message: expect.stringMatching(/restore it again/i),
    })
  })

  it('deletes the FIT files of Rides the restore removed, only after it worked, and does not mind failing to', async () => {
    const text = await goodBackup()
    const { files, kept } = fakeFiles()
    await saveProfile(newProfile())
    await saveRide(realRides().race, recording, files)
    const [mine] = await loadRides()
    expect(kept.has(mine!.fitFile!)).toBe(true)

    // The list of files to remove, then the profile.
    refuse('setItem', 2)
    expect(await restore(text, { files })).toMatchObject({ ok: false })
    await retryFileRemovals(files)
    expect(kept.has(mine!.fitFile!)).toBe(true)

    const remove = files.remove
    files.remove = async () => {
      throw new Error('blocked')
    }
    expect(await restore(text, { files })).toMatchObject({ ok: true })
    files.remove = remove
    await saveRide(realRides().race, recording, files)
    expect(await restore(text, { files })).toMatchObject({ ok: true })
    await until(() => kept.size === 0)
  })

  it('tries again at the next launch to delete a file that would not go', async () => {
    const text = await goodBackup()
    const { files, kept } = fakeFiles()
    await saveRide(realRides().training, recording, files)
    expect(kept.size).toBe(2)
    const remove = jest.spyOn(files, 'remove').mockRejectedValue(new Error('blocked'))
    expect(
      await restore(
        edited(text, (b) => {
          b.rides = []
        }),
        { files },
      ),
    ).toMatchObject({ ok: true })
    await until(() => remove.mock.calls.length === 2)
    remove.mockRestore()
    await retryFileRemovals(files)
    expect(kept.size).toBe(0)
  })

  it('takes back a deleted Ride with the files that would not go, and the next launch spares them', async () => {
    const { files, kept } = fakeFiles()
    await saveRide(realRides().training, recording, files)
    const [ride] = await loadRides()
    const { text } = await made()
    const remove = jest.spyOn(files, 'remove').mockRejectedValue(new Error('blocked'))
    expect(await deleteRide(ride!, files)).toBe('filesLeft')
    remove.mockRestore()
    expect(await restore(text, { files })).toMatchObject({ ok: true })
    await retryFileRemovals(files)
    expect((await loadRides())[0]!.fitFile).toBe(ride!.fitFile)
    expect([...kept.keys()].sort()).toEqual([ride!.fitFile!, chartFileName(ride!.id)].sort())
  })

  it('does not forget the files of a Ride deleted before the restore', async () => {
    const text = await goodBackup()
    const { files, kept } = fakeFiles()
    await saveRide(realRides().race, recording, files)
    const remove = jest.spyOn(files, 'remove').mockRejectedValue(new Error('blocked'))
    await deleteRide((await loadRides())[0]!, files)
    remove.mockRestore()
    expect(await restore(text, { files })).toMatchObject({ ok: true })
    expect(kept.size).toBeGreaterThan(0)
    await retryFileRemovals(files)
    expect(kept.size).toBe(0)
  })

  it('fills in the power bests of the Rides it brought back', async () => {
    const { files } = fakeFiles()
    await saveRide(realRides().training, recording, files)
    const text = edited((await made()).text, (b) => {
      delete b.rides[0].peaks
    })
    expect(await restore(text, { files })).toMatchObject({ ok: true })
    await until(async () => (await loadRides())[0]!.peaks !== undefined)
  })

  it('removes the chart file with the FIT file of a Ride it drops, and keeps both for a Ride it keeps', async () => {
    const onTrainer = (hour: number) => ({
      ...realRides().training,
      id: at(hour),
      finishedAtMs: at(hour),
    })
    const { files, kept } = fakeFiles()
    await saveRide(onTrainer(8), recording, files)
    const text = (await made()).text
    const keptFiles = [...kept.keys()]
    await saveRide(onTrainer(9), recording, files)
    expect(kept.size).toBe(4)

    expect(await restore(text, { files })).toMatchObject({ ok: true })
    await until(() => kept.size === 2)
    expect([...kept.keys()]).toEqual(keptFiles)
    expect(keptFiles).toContain(chartFileName(at(8)))
  })

  it('waits for a Ride still being saved, so it cannot appear after the restore', async () => {
    const text = await goodBackup()
    const { files } = fakeFiles()
    await saveProfile(newProfile())
    const pending = new Promise<void>((resolve) =>
      setTimeout(() => {
        void saveRide(realRides().ramp, undefined, files).then(() => resolve())
      }, 20),
    )
    expect(await restore(text, { pendingSaves: pending })).toMatchObject({ ok: true })
    await pending
    expect((await loadRides()).map((ride) => ride.kind)).toEqual(['training'])
  })

  it('replaces the Rides and the profile with the backup, and nothing else', async () => {
    const text = await goodBackup()
    await currentProgress()
    await AsyncStorage.setItem('badDogBikes.trainer.v1', '{"id":"t","name":"Kickr"}')
    expect(await restore(text)).toMatchObject({ ok: true, profile: playedProfile() })
    expect((await loadRides()).map((ride) => ride.kind)).toEqual(['training'])
    expect(await AsyncStorage.getItem('badDogBikes.trainer.v1')).toBe('{"id":"t","name":"Kickr"}')
  })
})

describe('restoring while old Rides are getting their power bests', () => {
  it('waits for the write in progress, so it cannot bring back a Ride the restore removed', async () => {
    const empty = checked((await made()).text)
    const { files } = fakeFiles()
    await saveRide(realRides().training, recording, files)
    const [ride] = await loadRides()
    await AsyncStorage.setItem(keyPrefix + ride!.id, JSON.stringify({ ...ride, peaks: undefined }))

    const setItem = jest.mocked(AsyncStorage.setItem)
    const write = setItem.getMockImplementation()!
    let started = () => {}
    let release = () => {}
    const writing = new Promise<void>((resolve) => {
      started = resolve
    })
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    setItem.mockImplementationOnce(async (key, value) => {
      started()
      await gate
      await write(key, value)
    })

    const filling = fillInPeaks(files)
    await writing
    const restoring = restoreBackup(empty, { pendingSaves: settled, files: null })
    // Long enough for a restore that does not wait to have finished.
    await new Promise((resolve) => setTimeout(resolve, 20))
    release()
    await Promise.all([filling, restoring])
    expect(await loadRides()).toEqual([])
  })
})

describe('progress an older version saved', () => {
  it('survives a backup, with the Rides the history screen can still show', async () => {
    const rides = realRides()
    const raceSummary = rides.race.summary as { race: object; report: object; courseName: string }
    const routeSummary = rides.route.summary as {
      layout: object
      end: { traps: unknown[] }
      report: object
    }
    const saved: object[] = [
      // Saved before summaries existed.
      { ...rides.training, summary: undefined, id: at(1), finishedAtMs: at(1) },
      // One of the first Rides with a summary.
      {
        ...rides.training,
        id: at(5),
        finishedAtMs: at(5),
        summary: JSON.parse(JSON.stringify(rides.training.summary)),
      },
      // A Race with penalties instead of Spills, on a course this version has since lost.
      {
        ...rides.race,
        id: at(2),
        finishedAtMs: at(2),
        course: 'route-removed',
        summary: {
          ...raceSummary,
          race: {
            ...raceSummary.race,
            track: 'route-removed',
            standings: [{ name: 'You', you: true, seconds: 100, meters: 2000, penaltySeconds: 5 }],
          },
        },
      },
      // A Route that is no longer in the app, with a time penalty on a Speed Trap.
      {
        ...rides.route,
        id: at(3),
        finishedAtMs: at(3),
        routeId: 'route-vanished',
        summary: {
          ...routeSummary,
          end: {
            ...routeSummary.end,
            traps: [{ index: 0, cleared: false, penaltySeconds: 5, speedKmh: 31, at: 200 }],
          },
        },
      },
      { ...rides.ramp, id: at(4), finishedAtMs: at(4) },
    ].map((entry) => {
      // The first saved training summaries had no repScale.
      if ('summary' in entry && entry.summary && 'ride' in (entry.summary as object))
        delete (entry.summary as { ride: { repScale?: number } }).ride.repScale
      // Rides saved before trainers reported distance have none of these.
      const old = Object.fromEntries(
        Object.entries(entry).filter(
          ([key]) =>
            !['trainerActiveSeconds', 'trainerDistanceMeters', 'virtualDistanceMeters'].includes(
              key,
            ),
        ),
      )
      return JSON.parse(JSON.stringify(old)) as object
    })
    for (const entry of saved)
      await AsyncStorage.setItem(keyPrefix + (entry as RideEntry).id, JSON.stringify(entry))
    await AsyncStorage.setItem(
      profileKey,
      JSON.stringify({
        version: 1,
        rep: 120,
        owned: ['terrier', 'coral-bmx', 'dalmatian'],
        rig: { dog: 'dalmatian', bike: 'coral-bmx', head: null, neck: 'red-bandana', trail: null },
        chain: { length: 2, lastRideDay: '2026-12-19' },
        pendingOffers: [{ rank: 2, itemIds: ['shiba'] }],
        depth: 3,
        rideCount: 4,
        dayOffset: 0,
        ftp: 250,
      }),
    )
    const profile = await loadProfile()
    const before = await loadRides()
    expect(before).toHaveLength(5)

    const file = await made()
    await AsyncStorage.clear()
    expect(
      await restoreBackup(checked(file.text), { pendingSaves: settled, files: null }),
    ).toMatchObject({ ok: true })

    expect(await loadProfile()).toEqual(profile)
    expect(profile.rig.move).toBe('spot-spin')
    const after = await loadRides()
    expect(after).toEqual(before)
    expect(after.map((entry) => describeRide(entry).title)).toHaveLength(5)
    expect(
      after.map((entry) =>
        entry.kind === 'race' ? entry.course : entry.kind === 'route' ? entry.routeId : null,
      ),
    ).toEqual(expect.arrayContaining(['route-removed', 'route-vanished']))
  })
})

describe('every Route and course the app has', () => {
  it('backs up and brings back a Ride on each, at several lap counts, finished and forfeited', async () => {
    const { files } = fakeFiles()
    const base = playedProfile()
    let id = 1_000
    for (const layout of routes) {
      for (const laps of new Set([1, 2, maxLaps(layout)])) {
        for (const finishSeconds of [812.5, null]) {
          const result: RouteResult = {
            routeId: layout.id,
            laps,
            minutesRidden: 13.5,
            finishSeconds,
            lengthMeters: layout.lengthMeters * laps,
            climbMeters: layout.climbMeters * laps,
          }
          const { report } = applyRouteRide(base, result, day)
          const traps = layout.traps.flatMap((_, i) =>
            Array.from({ length: laps }, (_l, lap) => ({
              index: lap * layout.traps.length + i,
              cleared: i % 2 === 0,
              spill: i % 2 === 0 ? null : ('flat' as const),
              speedKmh: 21.5,
              at: 100 + i,
            })),
          )
          await saveRide(
            routeEntry(
              { name: layout.name, traps: layout.traps },
              { result, traps, ridingSeconds: 800 },
              report,
              id++,
            ),
            undefined,
            files,
          )
        }
      }
    }
    for (const course of raceCourses) {
      for (const laps of [1, 2, 3]) {
        for (const finished of [true, false]) {
          const race: RaceResult = {
            track: course.id,
            laps,
            lapMeters: course.lapMeters,
            lapTimes: [300.5],
            finished,
            place: finished ? 2 : 4,
            seconds: 600,
            warmupSeconds: 0,
            cardsPlayed: 0,
            standings: [
              { name: 'Rex', you: false, seconds: finished ? 590 : null, meters: 9000.5 },
              { name: 'You', you: true, seconds: finished ? 600 : null, meters: 8000 },
            ],
          }
          await saveRide(raceEntry(race, applyRace(base, race, day).report, id++), undefined, files)
        }
      }
    }
    const before = await loadRides()
    expect(before.length).toBeGreaterThan(20)
    expect(
      JSON.stringify(routes.flatMap((r) => r.traps.map((t) => t.brakeMeters)).some((m) => m < 0)),
    ).toBe('true')

    const file = await made()
    expect(file.leftOut).toBe(0)
    await AsyncStorage.clear()
    expect(
      await restoreBackup(checked(file.text), { pendingSaves: settled, files: null }),
    ).toMatchObject({ ok: true })
    expect(await loadRides()).toEqual(before)
  })

  it('makes a backup of five thousand Rides, well past what the old limits allowed', async () => {
    const ride = realRides().route
    await AsyncStorage.multiSet(
      Array.from(
        { length: 5000 },
        (_, i) =>
          [keyPrefix + (i + 1), JSON.stringify({ ...ride, id: i + 1, finishedAtMs: i + 1 })] as [
            string,
            string,
          ],
      ),
    )
    const file = await made()
    expect(file.text.length).toBeGreaterThan(4 * 1024 * 1024)
    expect(checkBackup(file.text)).toMatchObject({ ok: true })
  })

  it('leaves out a Ride the checker cannot accept, says how many, and still makes a valid backup', async () => {
    const rides = realRides()
    await saveProfile(playedProfile())
    await saveRide(rides.training, undefined, null)
    await AsyncStorage.setItem(
      keyPrefix + 77,
      JSON.stringify({ ...rides.ramp, id: 77, finishedAtMs: 77, summary: { nonsense: true } }),
    )
    await AsyncStorage.setItem(
      keyPrefix + 78,
      JSON.stringify({ ...rides.race, id: 78, finishedAtMs: 78, rep: 'lots' }),
    )
    const file = await made()
    expect(file.leftOut).toBe(2)
    expect(checked(file.text).rides.map((r) => r.kind)).toEqual(['training'])
  })

  it('says it is the browser being full when a restore does not fit, and changes nothing', async () => {
    const text = await goodBackup()
    const before = await currentProgress()
    refuse('multiSet')
    expect(await restoreBackup(checked(text), { pendingSaves: settled, files: null })).toEqual({
      ok: false,
      message: expect.stringMatching(/full|space/i),
    })
    expect(await stored()).toEqual(before)
  })
})

describe('the backup is of the progress on screen', () => {
  it.each([
    ['an older profile, after a save that failed', JSON.stringify(newProfile())],
    ['data nothing can read', '{"version":1,'],
    ['nothing', null],
  ])('uses the live profile when storage holds %s', async (_what, raw) => {
    if (raw !== null) await AsyncStorage.setItem(profileKey, raw)
    const result = await createBackup(playedProfile(), noon)
    expect(result.ok && checked(result.text).profile).toEqual(playedProfile())
  })

  it('fails, with no file, for a profile that could not be restored', async () => {
    expect(await createBackup({ ...playedProfile(), rep: Number.NaN }, noon)).toEqual({
      ok: false,
      message: expect.stringMatching(/nothing was downloaded/i),
    })
  })
})

describe('the demo day offset', () => {
  it('is refused where it would push dates past four-digit years', async () => {
    const file = edited(await goodBackup(), (b) => {
      b.profile.dayOffset = 10_000_000
    })
    expect(checkBackup(file)).toMatchObject({ ok: false })
  })

  it('still allows far more days than the demo buttons could add, all with four-digit years', async () => {
    const file = edited(await goodBackup(), (b) => {
      b.profile.dayOffset = 365_000
    })
    const { profile } = checked(file)
    expect(localDay(profile.dayOffset)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(localDay(-profile.dayOffset)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('stored Rides a backup cannot hold', () => {
  const spoil = async () => {
    await saveRide(realRides().training, undefined, null)
    await AsyncStorage.setItem(keyPrefix + 1, 'not json')
    await AsyncStorage.setItem(keyPrefix + 2, JSON.stringify({ version: 9 }))
    await AsyncStorage.setItem(
      keyPrefix + 3,
      JSON.stringify({ ...realRides().ramp, id: 3, finishedAtMs: 3, rep: 'lots' }),
    )
  }

  it('are counted as left out of the backup, even the ones the history screen never shows', async () => {
    await spoil()
    expect((await made()).leftOut).toBe(3)
  })

  it('are counted before a restore removes them', async () => {
    await spoil()
    expect(await storedRides()).toEqual({ total: 4, unreadable: 3 })
  })

  it('do not stop the backup when two stored Rides claim the same id', async () => {
    const { training } = realRides()
    await saveRide(training, undefined, null)
    await AsyncStorage.setItem(keyPrefix + 'copy', JSON.stringify(training))
    const file = await made()
    expect(file.leftOut).toBe(1)
    expect(checked(file.text).rides).toHaveLength(1)
  })
})

describe('FIT files when the browser cannot say whether it has them', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  /** A backup of one recorded Ride, with that Ride and its FIT file still here. */
  async function recorded() {
    const { files, kept } = fakeFiles()
    await saveRide(realRides().race, recording, files)
    const text = (await made()).text
    const [ride] = await loadRides()
    return { files, kept, text, name: ride!.fitFile! }
  }

  it('keeps the file, and the Ride’s link to it, when the lookup fails', async () => {
    const { files, kept, text, name } = await recorded()
    files.has = async () => {
      throw new Error('IndexedDB did not answer.')
    }
    expect(await restoreBackup(checked(text), { pendingSaves: settled, files })).toMatchObject({
      ok: true,
    })
    expect(kept.has(name)).toBe(true)
    expect((await loadRides())[0]!.fitFile).toBe(name)
  })

  it('finishes in seconds, however many files never answer, and keeps them all', async () => {
    const { files } = fakeFiles()
    for (let i = 0; i < 40; i++)
      await saveRide(
        { ...realRides().race, id: at(12) + i * 1000, finishedAtMs: at(12) + i * 1000 },
        recording,
        files,
      )
    const text = (await made()).text
    files.has = () => new Promise<boolean>(() => {})
    jest.useFakeTimers()
    let result: unknown
    void restoreBackup(checked(text), { pendingSaves: settled, files }).then((r) => {
      result = r
    })
    await jest.advanceTimersByTimeAsync(15_000)
    expect(result).toMatchObject({ ok: true })
    expect((await loadRides()).filter((ride) => ride.fitFile !== null)).toHaveLength(40)
  })

  it('does not wait for a deletion that never answers', async () => {
    const { files } = await recorded()
    const empty = edited((await made()).text, (b) => {
      b.rides = []
    })
    files.remove = () => new Promise<void>(() => {})
    await expect(
      restoreBackup(checked(empty), { pendingSaves: settled, files }),
    ).resolves.toMatchObject({ ok: true })
  }, 1000)

  it('keeps the file of a Ride the backup still has, though the backup was made where there was no file', async () => {
    const { files, kept, text, name } = await recorded()
    const elsewhere = edited(text, (b) => {
      b.rides[0].fitFile = null
    })
    expect(await restoreBackup(checked(elsewhere), { pendingSaves: settled, files })).toMatchObject(
      { ok: true },
    )
    expect(kept.has(name)).toBe(true)
    expect((await loadRides())[0]!.fitFile).toBe(name)
  })
})

describe('putting progress back when storage is nearly full', () => {
  it('frees what the restore wrote before writing the old Rides again', async () => {
    const rides = realRides()
    const entry = (id: number, note: string) =>
      JSON.stringify({ ...rides.ramp, id, finishedAtMs: id, note })
    await saveProfile(newProfile())
    // The Ride the backup removes is stored first, so it would be written back first.
    await AsyncStorage.setItem(keyPrefix + 1, entry(1, 'x'.repeat(3000)))
    await AsyncStorage.setItem(keyPrefix + 2, entry(2, ''))
    const backup = checked(
      edited((await made()).text, (b) => {
        const [first] = b.rides.filter((r: { id: number }) => r.id === 2)
        b.rides = [{ ...first, summary: { ...first.summary, ride: { ...first.summary.ride } } }]
        b.profile.routeBests = Object.fromEntries(
          Array.from({ length: 200 }, (_, i) => [`route-${i}`, 100]),
        )
      }),
    )
    // Ride 2 comes back far bigger than it is now.
    backup.rides[0]!.summary = {
      ...rides.route.summary,
      layout: {
        name: 'n'.repeat(500),
        traps: Array.from(
          { length: 25 },
          () => (rides.route.summary as { layout: { traps: object[] } }).layout.traps[0]!,
        ),
      },
    } as never
    const before = await stored()
    const quota =
      Object.entries(before).reduce((sum, [k, v]) => sum + k.length + v!.length, 0) + 100
    const real = { setItem: AsyncStorage.setItem, multiSet: AsyncStorage.multiSet }
    const write = async (key: string, value: string) => {
      const others = Object.entries(await stored())
        .filter(([k]) => k !== key)
        .reduce((sum, [k, v]) => sum + k.length + v!.length, 0)
      if (others + key.length + value.length > quota) throw new Error('QuotaExceededError')
      await real.multiSet([[key, value]])
    }
    AsyncStorage.setItem = write
    AsyncStorage.multiSet = (async (pairs: [string, string][]) => {
      for (const [k, v] of pairs) await write(k, v)
    }) as typeof AsyncStorage.multiSet
    const result = await restoreBackup(backup, { pendingSaves: settled, files: null })
    Object.assign(AsyncStorage, real)
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/not changed/i) })
    expect(await stored()).toEqual(before)
  })
})
