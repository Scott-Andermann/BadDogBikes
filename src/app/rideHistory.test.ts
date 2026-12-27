import AsyncStorage from '@react-native-async-storage/async-storage'
import FitParser from 'fit-file-parser'
import type {
  Earnings,
  RaceResult,
  RideReport,
  RideResult,
  RouteReport,
  RouteResult,
} from './profile'
import {
  deleteRide,
  fillInPeaks,
  followRides,
  fitFileName,
  keepRide,
  keyPrefix,
  loadRides,
  raceEntry,
  retryFileRemovals,
  routeEntry,
  saveRide,
  stopFillingInPeaks,
  trainingEntry,
  type RideFiles,
} from './rideHistory'
import { roadOf } from './bestLap'
import { recordsFromRides } from './recordsHall'
import { chartFileName, loadChart } from './rideChart'
import { buildRideFit } from '../core/ride-fit'
import { routes } from '../race/routes'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const earnings = (total: number) => ({ rep: { total } }) as Earnings
const recording = (watts: number[]) => ({
  startedAtMs: Date.UTC(2026, 11, 19, 8),
  samples: watts.map((powerWatts, i) => ({
    timestampMs: Date.UTC(2026, 11, 19, 8) + i * 1000,
    powerWatts,
    cadenceRpm: 90,
  })),
  pauses: [],
})
const route = {
  routeId: 'gone',
  laps: 1,
  minutesRidden: 12,
  finishSeconds: 700,
  lengthMeters: 5000,
  climbMeters: 50,
}
const routeReport = { ...earnings(40), isBest: false } as RouteReport

const buildRoute = (result: RouteResult, finishedAtMs: number) =>
  routeEntry(
    { name: 'Old Road', traps: [] },
    { result, traps: [], ridingSeconds: 700 },
    routeReport,
    finishedAtMs,
  )

function fakeFiles(failWrites = false) {
  const written = new Map<string, Uint8Array>()
  const files: RideFiles = {
    write: async (name, bytes) => {
      if (failWrites) throw new Error('disk full')
      written.set(name, bytes)
    },
    uri: async (name) => `file:///rides/${name}`,
    read: async (name) => written.get(name)!,
    has: async (name) => written.has(name),
    remove: async (name) => {
      written.delete(name)
    },
  }
  return { files, written }
}

beforeEach(() => AsyncStorage.clear())
afterEach(() => stopFillingInPeaks())

/** Waits for work nobody hands back a promise for. */
async function until(done: () => Promise<boolean>) {
  for (let i = 0; i < 100; i++) {
    if (await done()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('It never happened.')
}

describe('entry builders', () => {
  it('keeps a Forfeited Ride Forfeited, with the Rep it kept', () => {
    const ride = {
      type: 'Threshold',
      records: [{ passed: true }, { passed: false }],
      minutesRidden: 20,
      repScale: 1,
      forfeited: true,
    } as RideResult
    expect(
      trainingEntry(
        ride,
        { ...earnings(300), depthBefore: 4, depthAfter: 5, bossWon: false } as RideReport,
        5,
      ),
    ).toMatchObject({
      kind: 'training',
      forfeited: true,
      passes: 1,
      challenges: 2,
      depth: 4,
      rep: 300,
      minutesRidden: 20,
      averageWatts: null,
      fitFile: null,
    })
    expect(buildRoute({ ...route, finishSeconds: null }, 5)).toMatchObject({
      kind: 'route',
      finishSeconds: null,
    })
  })

  it('records a Race left early as unfinished, with riding time including its warm-up, with the recorded average', () => {
    const race = {
      track: 'furnace',
      laps: 2,
      finished: false,
      place: 3,
      seconds: 90,
      warmupSeconds: 30,
      standings: [{}, {}, {}, {}],
      recording: recording([100, 200, 300]),
    } as unknown as RaceResult
    expect(raceEntry(race, earnings(10), 5)).toMatchObject({
      kind: 'race',
      finished: false,
      place: 3,
      fieldSize: 4,
      minutesRidden: 2,
      averageWatts: 200,
    })
  })
})

describe('the best lap a Race saves', () => {
  const race = (change: object = {}) =>
    ({
      track: 'furnace',
      laps: 3,
      lapMeters: 1000,
      lapTimes: [92, 88, 90],
      finished: true,
      place: 1,
      seconds: 270,
      warmupSeconds: 0,
      standings: [{}],
      recording: recording([200]),
      trainerActiveSeconds: 270,
      ...change,
    }) as unknown as RaceResult

  it('is its fastest lap, placed after the laps before it, on the road as it is now', () => {
    expect(raceEntry(race(), earnings(10), 5).bestLap).toEqual({
      seconds: 88,
      startSeconds: 92,
      startMeters: 1000,
      lapMeters: 1000,
      solo: false,
      road: roadOf('furnace'),
    })
  })

  it.each([
    ['left early', { finished: false }],
    ['ridden on the pads', { trainerActiveSeconds: undefined }],
  ])('is not kept for a Race %s', (_why, change) => {
    expect(raceEntry(race(change), earnings(10), 5).bestLap).toBeUndefined()
  })
})

describe('saveRide and loadRides', () => {
  it('lists Rides newest first and writes the FIT file the entry names', async () => {
    const { files, written } = fakeFiles()
    const older = buildRoute(route, Date.UTC(2026, 11, 18, 9))
    const newer = trainingEntry(
      {
        type: 'Endurance',
        records: [],
        minutesRidden: 30,
        repScale: 1,
        forfeited: false,
      } as RideResult,
      { ...earnings(5), depthBefore: 1, depthAfter: 1, bossWon: false } as RideReport,
      Date.UTC(2026, 11, 19, 9),
    )
    await saveRide(newer, recording([150, 160]), files)
    await saveRide(older, undefined, files)
    const rides = await loadRides()
    expect(rides.map((r) => r.id)).toEqual([newer.id, older.id])
    expect(rides[0]!.fitFile).not.toBeNull()
    expect(rides[1]!.fitFile).toBeNull()
    const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(
      Uint8Array.from(written.get(rides[0]!.fitFile!)!).buffer,
    )
    expect(fit.records).toHaveLength(2)
  })

  it('saves the same trainer distance in history and the exported FIT totals', async () => {
    const { files, written } = fakeFiles()
    const data = recording([150, 160])
    const ride: RideResult = {
      type: 'Endurance',
      records: [],
      minutesRidden: 1,
      repScale: 1,
      forfeited: true,
      trainerActiveSeconds: 2.25,
      trainerDistanceMeters: 21,
      recording: {
        ...data,
        distanceMeters: 21,
        samples: data.samples.map((s, i) => ({ ...s, distanceMeters: i * 12 })),
      },
    }
    const report = { ...earnings(5), depthBefore: 1, depthAfter: 1, bossWon: false } as RideReport
    await saveRide(trainingEntry(ride, report, 1_000), ride.recording, files)

    const [saved] = await loadRides()
    expect(saved).toMatchObject({ trainerActiveSeconds: 2.25, trainerDistanceMeters: 21 })
    const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(
      Uint8Array.from(written.get(saved!.fitFile!)!).buffer,
    )
    expect(fit.records?.map((record) => record.distance)).toEqual([0, 12])
    expect(fit.laps?.[0]?.total_distance).toBe(21)
    expect(fit.sessions?.[0]?.total_distance).toBe(21)
  })

  it('reopens the saved training summary without duplicating its FIT recording', async () => {
    const common = {
      shieldUsed: false,
      bumped: false,
      isBoss: false,
      raceWon: false,
      bonusRep: 0,
      repMultiplier: 1,
    }
    const records: RideResult['records'] = [
      { ...common, passed: true, grade: 'Cyan', streak: 1 },
      { ...common, passed: false, grade: 'Grey', streak: 0 },
    ]
    const ride = {
      type: 'Threshold',
      records,
      minutesRidden: 30,
      repScale: 1,
      forfeited: false,
      recording: recording([120, 180]),
    } as RideResult
    const report = {
      ...earnings(300),
      depthBefore: 4,
      depthAfter: 5,
      bossWon: true,
      chainAfter: 3,
    } as RideReport

    await saveRide(trainingEntry(ride, report, 1_000), ride.recording, fakeFiles().files)

    const [saved] = await loadRides()
    expect(saved).toMatchObject({
      kind: 'training',
      averageWatts: 150,
      summary: { ride: { records }, report: { depthAfter: 5, chainAfter: 3 } },
    })
    expect(saved).not.toHaveProperty('summary.ride.recording')
  })

  it('still opens a row saved before summaries were stored', async () => {
    const legacy = {
      version: 1,
      id: 1_000,
      finishedAtMs: 1_000,
      kind: 'ramp',
      ftp: 250,
      minutesRidden: 20,
      rep: 40,
      averageWatts: null,
      fitFile: null,
    }
    await AsyncStorage.setItem('badDogBikes.ride.v1.1000', JSON.stringify(legacy))
    expect(await loadRides()).toEqual([legacy])
  })

  it('skips an entry it cannot read without hiding the others', async () => {
    await saveRide(buildRoute(route, 1_000), undefined, null)
    await AsyncStorage.setItem('badDogBikes.ride.v1.2000', '{not json')
    await AsyncStorage.setItem(
      'badDogBikes.ride.v1.3000',
      JSON.stringify({ version: 1, id: 3000, kind: 'unicycle' }),
    )
    expect((await loadRides()).map((r) => r.id)).toEqual([1_000])
  })

  it('still saves the entry, without a file, when the FIT file cannot be written', async () => {
    const { files } = fakeFiles(true)
    expect(await saveRide(buildRoute(route, 1_000), recording([100]), files)).toBe(true)
    expect((await loadRides())[0]).toMatchObject({ id: 1_000, fitFile: null })
  })

  it('tells the caller when the entry itself cannot be saved', async () => {
    // The mock's own implementation stays; only the next write fails.
    const setItem = AsyncStorage.setItem as jest.Mock
    setItem.mockRejectedValueOnce(new Error('full'))
    expect(await saveRide(buildRoute(route, 1_000), undefined, null)).toBe(false)
  })

  it('leaves no FIT file behind when the entry itself cannot be saved', async () => {
    const { files, written } = fakeFiles()
    const write = jest.spyOn(files, 'write')
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'))
    expect(await saveRide(buildRoute(route, 1_000), recording([100]), files)).toBe(false)
    expect(write).toHaveBeenCalledTimes(1)
    expect(written.size).toBe(0)
  })

  it('gives two Rides on one day separate files', async () => {
    const { files, written } = fakeFiles()
    const first = buildRoute(route, new Date(2026, 11, 19, 8, 0, 0).getTime())
    const second = buildRoute(route, new Date(2026, 11, 19, 17, 30, 0).getTime())
    await saveRide(first, recording([100]), files)
    await saveRide(second, recording([200]), files)
    const rides = await loadRides()
    const [b, a] = rides
    expect(a!.fitFile).not.toBe(b!.fitFile)
    expect(written.size).toBe(2)
  })
})

it('keeps player splits in saved races and ranks the fastest lap independently of total time', async () => {
  const race = {
    track: 'furnace',
    laps: 2,
    lapMeters: 1000,
    finished: true,
    place: 2,
    seconds: 90,
    warmupSeconds: 0,
    trainerActiveSeconds: 90,
    cardsPlayed: 0,
    standings: [],
  } satisfies RaceResult
  const fastestRace = raceEntry({ ...race, lapTimes: [44, 46] }, earnings(40), 1700000010000)
  const fastestLap = raceEntry(
    { ...race, laps: 3, seconds: 145, lapTimes: [57, 39, 49] },
    earnings(40),
    1700000020000,
  )
  const unfinished = raceEntry(
    { ...race, finished: false, lapTimes: [20] },
    earnings(40),
    1700000030000,
  )
  await saveRide(fastestRace)
  await saveRide(fastestLap)
  await saveRide(unfinished)

  const rides = (await loadRides()).filter((ride) =>
    [fastestRace.id, fastestLap.id, unfinished.id].includes(ride.id),
  )
  expect(rides.find((ride) => ride.id === fastestLap.id)).toMatchObject({
    summary: { race: { lapTimes: [57, 39, 49] } },
  })
  expect(recordsFromRides(rides).raceLapBests).toEqual([{ ride: fastestLap, lap: 2, seconds: 39 }])
})

describe('keepRide', () => {
  const entry = buildRoute(route, Date.UTC(2026, 11, 19, 9))
  const pending = Promise.resolve()

  it('tells the rider when the entry cannot be saved, keeps nothing, and still hands the Ride back', async () => {
    const tell = jest.fn()
    ;(AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('quota'))
    await expect(keepRide(entry, undefined, { pending, tell })).resolves.toMatchObject({
      entry: { id: entry.id },
      chart: null,
      past: [],
    })
    expect(tell).toHaveBeenCalledTimes(1)
    expect(tell.mock.calls[0]![0]).toBe('Ride not saved')
    expect(await loadRides()).toEqual([])
  })

  it('says nothing when the entry is saved', async () => {
    const tell = jest.fn()
    await keepRide(entry, undefined, { pending, tell })
    expect(tell).not.toHaveBeenCalled()
    expect(await loadRides()).toHaveLength(1)
  })

  it('counts a Ride still being saved among the past ones, and no later Ride', async () => {
    const later = buildRoute(route, entry.finishedAtMs + 60_000)
    await saveRide(buildRoute(route, later.finishedAtMs + 60_000), undefined, null)
    const first = keepRide(entry, undefined, { pending })
    const second = keepRide(later, undefined, { pending: first.then(() => {}) })
    expect((await second).past?.map((ride) => ride.id)).toEqual([entry.id])
  })

  it('saves the Ride when past Rides cannot be loaded', async () => {
    jest.mocked(AsyncStorage.getAllKeys).mockRejectedValueOnce(new Error('broken'))
    // Not an empty list, which would make this look like the first Ride.
    expect((await keepRide(entry, undefined, { pending })).past).toBeNull()
    expect(await loadRides()).toHaveLength(1)
  })
})

describe('fillInPeaks', () => {
  /** An entry from before peaks were kept, with its FIT file. */
  async function oldRide(files: RideFiles, id: number, watts: number, change: object = {}) {
    const data = recording(Array.from({ length: 70 }, () => watts))
    await files.write(`${id}.fit`, buildRideFit(data.startedAtMs, data.samples).bytes)
    const entry = {
      ...buildRoute(route, id),
      trainerActiveSeconds: 70,
      fitFile: `${id}.fit`,
      ...change,
    }
    await AsyncStorage.setItem(keyPrefix + id, JSON.stringify(entry))
  }
  const peaksById = async () =>
    Object.fromEntries((await loadRides()).map((ride) => [ride.id, ride.peaks]))

  it('shows the Rides at once, then again once the older ones have been read', async () => {
    const { files } = fakeFiles()
    await oldRide(files, 1, 150)
    const shown: unknown[] = []
    await followRides((rides) => shown.push(rides[0]!.peaks?.[60]), files)
    expect(shown).toEqual([undefined, 150])
  })

  it('works out the peaks, marks a damaged file, and reads nothing the second time', async () => {
    const { files, written } = fakeFiles()
    await oldRide(files, 1, 150)
    await oldRide(files, 2, 200)
    await oldRide(files, 3, 250)
    written.get('2.fit')![20]! ^= 1
    const read = jest.spyOn(files, 'read')
    await fillInPeaks(files)
    const peaks = await peaksById()
    expect(peaks[1]).toMatchObject({ 60: 150 })
    expect(peaks[2]).toEqual({})
    expect(peaks[3]).toMatchObject({ 60: 250 })
    read.mockClear()
    await fillInPeaks(files)
    expect(read).not.toHaveBeenCalled()
  })

  it('marks a missing file, and leaves a Ride on the pads alone', async () => {
    const { files } = fakeFiles()
    await oldRide(files, 2, 200, { trainerActiveSeconds: null })
    await oldRide(files, 3, 250)
    await files.remove('3.fit')
    await fillInPeaks(files)
    expect(await peaksById()).toEqual({ 2: undefined, 3: {} })
  })

  /** Newest first, so Ride 2 is read between the other two. */
  async function middleFileFails() {
    const { files } = fakeFiles()
    for (const id of [1, 2, 3]) await oldRide(files, id, 150)
    const read = files.read
    files.read = async (name) => {
      if (name === '2.fit') throw new Error('IndexedDB did not answer.')
      return read(name)
    }
    return files
  }

  it('gives up a file that cannot be read while storage still answers, and goes on to the older Rides', async () => {
    const files = await middleFileFails()
    await fillInPeaks(files)
    expect(await peaksById()).toMatchObject({ 1: { 60: 150 }, 2: {}, 3: { 60: 150 } })
    expect((await peaksById())[2]).toEqual({})
  })

  it('gives up no file when storage stops answering during a read, and leaves the rest for the next launch', async () => {
    const files = await middleFileFails()
    const { has, read } = files
    let stuck = false
    files.read = async (name) => {
      stuck = name === '2.fit'
      return read(name)
    }
    files.has = async (name) => {
      if (stuck) throw new Error('IndexedDB did not answer.')
      return has(name)
    }
    await fillInPeaks(files)
    expect(await peaksById()).toEqual({
      1: undefined,
      2: undefined,
      3: expect.objectContaining({ 60: 150 }),
    })
  })

  it('writes nothing for a file that turns out unreadable after the run was stopped', async () => {
    const files = await middleFileFails()
    const has = files.has
    let stopped: Promise<void> | undefined
    let looks = 0
    // The second look at Ride 2 is the check after its failed read.
    files.has = async (name) => {
      if (name === '2.fit' && ++looks === 2) stopped = stopFillingInPeaks()
      return has(name)
    }
    await fillInPeaks(files)
    await stopped
    expect(looks).toBe(2)
    expect(await peaksById()).toEqual({
      1: undefined,
      2: undefined,
      3: expect.objectContaining({ 60: 150 }),
    })
  })

  /** Holds every file read until `release`; `reading` settles when the first one starts. */
  function heldReads(files: RideFiles) {
    const read = files.read
    let started = () => {}
    let release = () => {}
    const reading = new Promise<void>((resolve) => {
      started = resolve
    })
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const held = jest.spyOn(files, 'read').mockImplementation(async (name) => {
      started()
      await gate
      return read(name)
    })
    return { held, reading, release }
  }

  it('gives up the whole run at the first storage error, so a stuck browser is asked once', async () => {
    const { files } = fakeFiles()
    for (const id of [1, 2, 3]) await oldRide(files, id, 150)
    const has = jest.spyOn(files, 'has').mockRejectedValue(new Error('IndexedDB did not answer.'))
    await fillInPeaks(files)
    expect(has).toHaveBeenCalledTimes(1)
  })

  it('does not hold up the save of a new Ride while a file read hangs', async () => {
    const { files } = fakeFiles()
    await oldRide(files, 1, 150)
    const { reading, release } = heldReads(files)
    const filling = fillInPeaks(files)
    await reading
    await keepRide(buildRoute(route, 2), undefined, { pending: Promise.resolve() })
    expect((await loadRides()).map((ride) => ride.id)).toEqual([2, 1])
    release()
    await filling
  })

  it('once stopped, writes nothing from the read in progress and starts no other file', async () => {
    const { files } = fakeFiles()
    for (const id of [1, 2]) await oldRide(files, id, 150)
    const { held, reading, release } = heldReads(files)
    void fillInPeaks(files)
    await reading
    const stopped = stopFillingInPeaks()
    release()
    await stopped
    expect(held).toHaveBeenCalledTimes(1)
    expect(await peaksById()).toEqual({ 1: undefined, 2: undefined })
  })

  it('does not bring back a Ride deleted while its file was being read', async () => {
    const { files } = fakeFiles()
    await oldRide(files, 1, 150)
    const read = files.read
    files.read = async (name) => {
      await AsyncStorage.removeItem(keyPrefix + 1)
      return read(name)
    }
    await fillInPeaks(files)
    expect(await loadRides()).toEqual([])
  })

  it('starts again after a delete, without the delete waiting for it', async () => {
    const { files } = fakeFiles()
    for (const id of [1, 2]) await oldRide(files, id, 150)
    const { reading, release } = heldReads(files)
    await deleteRide((await loadRides())[0]!, files)
    await reading
    expect(await peaksById()).toEqual({ 1: undefined })
    release()
    await until(async () => (await peaksById())[1] !== undefined)
  })

  it('brings back neither of two Rides deleted at once, though the first delete starts it again', async () => {
    const { files } = fakeFiles()
    for (const id of [1, 2, 3]) await oldRide(files, id, 150)
    const removeItem = jest.mocked(AsyncStorage.removeItem)
    const really = removeItem.getMockImplementation()!
    const [, second, first] = await loadRides()
    // The second Ride goes between the check that it is still there and the write of its peaks.
    const setItem = jest.mocked(AsyncStorage.setItem)
    const write = setItem.getMockImplementation()!
    setItem.mockImplementation(async (key, value) => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      await write(key, value)
    })
    removeItem.mockImplementation(async (key) => {
      if (key === keyPrefix + second!.id) await new Promise((resolve) => setTimeout(resolve, 10))
      await really(key)
    })
    await Promise.all([deleteRide(first!, files), deleteRide(second!, files)])
    await until(async () => (await peaksById())[3] !== undefined)
    await stopFillingInPeaks()
    setItem.mockImplementation(write)
    removeItem.mockImplementation(really)
    expect((await loadRides()).map((ride) => ride.id)).toEqual([3])
  })
})

describe('deleteRide', () => {
  const onTrainer = (hour: number) =>
    buildRoute({ ...route, trainerActiveSeconds: 2 }, new Date(2026, 11, 19, hour).getTime())
  const filesOf = (id: number) => [fitFileName(id), chartFileName(id)]
  async function twoRides() {
    const { files, written } = fakeFiles()
    const rides = [onTrainer(8), onTrainer(17)] as const
    for (const ride of rides) await saveRide(ride, recording([100, 200]), files)
    const [kept, gone] = await loadRides()
    return { files, written, gone: gone!, kept: kept! }
  }

  it('removes the entry and both its files, and leaves another Ride from the same day alone', async () => {
    const { files, written, gone, kept } = await twoRides()
    expect(written.size).toBe(4)
    expect(await deleteRide(gone, files)).toBe('deleted')
    expect(await loadRides()).toEqual([kept])
    expect([...written.keys()].sort()).toEqual(filesOf(kept.id).sort())
  })

  /** Deletes a Ride whose FIT file will not go, as when the browser blocks it. */
  async function fitFileStays() {
    const rides = await twoRides()
    const { files, gone } = rides
    const remove = files.remove
    files.remove = async (name) => {
      if (name === gone.fitFile) throw new Error('blocked')
      await remove(name)
    }
    expect(await deleteRide(gone, files)).toBe('filesLeft')
    files.remove = remove
    await stopFillingInPeaks()
    return rides
  }

  it('removes the entry and the other file when one cannot be removed, and tries that one again at the next launch', async () => {
    const { files, written, gone, kept } = await fitFileStays()
    expect(await loadRides()).toEqual([kept])
    expect([...written.keys()].sort()).toEqual([...filesOf(kept.id), gone.fitFile].sort())
    await retryFileRemovals(files)
    expect([...written.keys()].sort()).toEqual(filesOf(kept.id).sort())
    // Nothing is left to try.
    const remove = jest.spyOn(files, 'remove')
    await retryFileRemovals(files)
    expect(remove).not.toHaveBeenCalled()
  })

  it('has the names on the list before the entry goes, so closing the app midway leaves no file behind', async () => {
    const { files, written, gone, kept } = await twoRides()
    let midway: [string, string | null][] = []
    const removeItem = jest.mocked(AsyncStorage.removeItem)
    const really = removeItem.getMockImplementation()!
    removeItem.mockImplementationOnce(async (key) => {
      await really(key)
      midway = [...(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))]
    })
    const before = new Map(written)
    await deleteRide(gone, files)
    await stopFillingInPeaks()
    // The device as it was the moment the entry went.
    await AsyncStorage.clear()
    await AsyncStorage.multiSet(midway as [string, string][])
    for (const [name, bytes] of before) written.set(name, bytes)
    await retryFileRemovals(files)
    expect([...written.keys()].sort()).toEqual(filesOf(kept.id).sort())
  })

  it('spares a file an entry names again, even one too damaged to open', async () => {
    const { files, written, gone } = await fitFileStays()
    await AsyncStorage.setItem(keyPrefix + gone.id, JSON.stringify(gone).slice(0, -20))
    await retryFileRemovals(files)
    expect(written.has(gone.fitFile!)).toBe(true)
  })

  it('removes nothing while the entries cannot be read, and tries again later', async () => {
    const { files, written, gone } = await fitFileStays()
    jest.mocked(AsyncStorage.getAllKeys).mockRejectedValueOnce(new Error('broken'))
    await retryFileRemovals(files)
    expect(written.has(gone.fitFile!)).toBe(true)
    await retryFileRemovals(files)
    expect(written.has(gone.fitFile!)).toBe(false)
  })

  it('still deletes when storage is too full for the list, and lists what is left once there is room', async () => {
    const { files, written, gone } = await twoRides()
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('quota'))
    jest.spyOn(files, 'remove').mockRejectedValueOnce(new Error('blocked'))
    expect(await deleteRide(gone, files)).toBe('filesLeft')
    expect(written.size).toBe(3)
    await retryFileRemovals(files)
    expect(written.size).toBe(2)
  })

  it('touches no file when the entry cannot be removed', async () => {
    const { files, written, gone } = await twoRides()
    jest.mocked(AsyncStorage.removeItem).mockRejectedValueOnce(new Error('broken'))
    expect(await deleteRide(gone, files)).toBe('failed')
    await retryFileRemovals(files)
    expect(await loadRides()).toHaveLength(2)
    expect(written.size).toBe(4)
  })

  it('never removes a file by a name the app does not make', async () => {
    const { files, gone } = await twoRides()
    const remove = jest.spyOn(files, 'remove')
    await deleteRide({ ...gone, fitFile: '../profile.json' }, files)
    expect(remove.mock.calls).toEqual([[chartFileName(gone.id)]])
  })

  it('waits for the power bests being written, so they cannot bring the Ride back', async () => {
    const { files, gone, kept } = await twoRides()
    await AsyncStorage.setItem(keyPrefix + gone.id, JSON.stringify({ ...gone, peaks: undefined }))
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
    const deleting = deleteRide(gone, files)
    // Long enough for a delete that does not wait to have finished.
    await new Promise((resolve) => setTimeout(resolve, 20))
    release()
    await Promise.all([filling, deleting])
    expect((await loadRides()).map((ride) => ride.id)).toEqual([kept.id])
  })
})

describe('what a trainer Ride adds to its entry', () => {
  const layout = routes.find((r) => r.id === 'route-sizzle')!
  const rider = { ftp: 200, riderKg: 70 }
  // One sample a second up the whole Route, 10 m each.
  const seconds = Math.ceil(layout.lengthMeters / 10)
  const data = {
    ...recording([]),
    samples: Array.from({ length: seconds }, (_, i) => ({
      timestampMs: Date.UTC(2026, 11, 19, 8) + i * 1000,
      powerWatts: 200,
      cadenceRpm: 90,
      heartRateBpm: 150,
      rideSeconds: i + 1,
      courseMeters: (i + 1) * 10,
    })),
  }
  const result: RouteResult = {
    routeId: layout.id,
    laps: 1,
    minutesRidden: 5,
    finishSeconds: seconds,
    lengthMeters: layout.lengthMeters,
    climbMeters: layout.climbMeters,
    lapTimes: [seconds],
    trainerActiveSeconds: seconds,
  }
  const entryOf = (change: Partial<RouteResult>) =>
    routeEntry(
      layout,
      {
        result: { ...result, ...change },
        traps: [],
        recording: data,
        courseEnd: { rideSeconds: seconds, courseMeters: layout.lengthMeters },
      },
      routeReport,
      1_000,
      rider,
    )

  it('keeps the rider as they were, the numbers, the best lap and the climbs, but no heart rate', () => {
    const entry = entryOf({})
    expect(entry).toMatchObject({
      riderFtp: 200,
      riderKg: 70,
      hasHeartRate: true,
      numbers: { averageWatts: 200 },
      peaks: { 5: 200 },
      bestLap: { seconds, solo: true, lapMeters: layout.lengthMeters, startSeconds: 0 },
    })
    expect(entry.climbs!.length).toBeGreaterThan(0)
    expect(JSON.stringify(entry)).not.toContain('heartRateBpm')
  })

  it('shows one average everywhere: a spike the key numbers leave out is not in the history list either', () => {
    const samples = data.samples.map((sample, i) =>
      i === 10 ? { ...sample, powerWatts: 30_000 } : sample,
    )
    const entry = routeEntry(
      layout,
      { result, traps: [], recording: { ...data, samples } },
      routeReport,
      1_000,
      rider,
    )
    expect(entry.averageWatts).toBe(200)
  })

  it('keeps the climbs of a quit Ride, but no best lap', () => {
    const entry = entryOf({ finishSeconds: null })
    expect(entry.climbs!.length).toBeGreaterThan(0)
    expect(entry).not.toHaveProperty('bestLap')
  })

  it('counts a finished Time Trial, starting after its run-up', () => {
    const trial = {
      finishSeconds: null,
      timeTrial: { finished: true, bestLapSeconds: 90, attempts: 1 },
      runUpSeconds: 20,
      lapTimes: [90],
    }
    expect(entryOf(trial).bestLap).toMatchObject({
      seconds: 90,
      startSeconds: 20,
      startMeters: layout.lengthMeters,
    })
  })

  it('adds nothing, and writes no chart, for a Ride on the pads', async () => {
    const { files, written } = fakeFiles()
    const entry = entryOf({ trainerActiveSeconds: undefined })
    for (const field of [
      'riderFtp',
      'riderKg',
      'numbers',
      'peaks',
      'bestLap',
      'climbs',
      'hasHeartRate',
    ])
      expect(entry).not.toHaveProperty(field)
    await saveRide(entry, data, files)
    expect([...written.keys()]).toEqual([(await loadRides())[0]!.fitFile])
  })

  it('leaves out what it cannot work out from no readings', () => {
    const entry = routeEntry(layout, { result, traps: [] }, routeReport, 1_000, rider)
    expect(entry).toMatchObject({ peaks: {}, climbs: [], hasHeartRate: false })
    expect(entry).not.toHaveProperty('numbers')
  })

  it('writes the chart, with the Ghost the Ride started against', async () => {
    const { files } = fakeFiles()
    const ghost = { seconds: 80, samples: [{ t: 0, meters: 0, power: 200, speed: 10 }] }
    await saveRide(entryOf({}), data, files, ghost)
    expect(await loadChart(1_000, files)).toMatchObject({
      rideId: 1_000,
      ghostBefore: { seconds: 80 },
    })
  })

  it('keeps the entry and its FIT file when the chart cannot be written', async () => {
    const { files, written } = fakeFiles()
    const write = files.write
    files.write = async (name, bytes) => {
      if (name.endsWith('.json')) throw new Error('disk full')
      await write(name, bytes)
    }
    expect(await saveRide(entryOf({}), data, files)).toBe(true)
    const [saved] = await loadRides()
    expect(written.has(saved!.fitFile!)).toBe(true)
    expect(await loadChart(1_000, files)).toBeNull()
  })
})
