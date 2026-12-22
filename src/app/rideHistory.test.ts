import AsyncStorage from '@react-native-async-storage/async-storage'
import FitParser from 'fit-file-parser'
import type { Earnings, RaceResult, RideReport, RideResult, RouteReport, RouteResult } from './profile'
import { keepRide, loadRides, raceEntry, routeEntry, saveRide, trainingEntry, type RideFiles } from './rideHistory'
import { recordsFromRides } from './recordsHall'

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

const earnings = (total: number) => ({ rep: { total } }) as Earnings
const recording = (watts: number[]) => ({
  startedAtMs: Date.UTC(2026, 11, 19, 8),
  samples: watts.map((powerWatts, i) => ({ timestampMs: Date.UTC(2026, 11, 19, 8) + i * 1000, powerWatts, cadenceRpm: 90 })),
  pauses: [],
})
const route = { routeId: 'gone', laps: 1, minutesRidden: 12, finishSeconds: 700, lengthMeters: 5000, climbMeters: 50 }
const routeReport = { ...earnings(40), isBest: false } as RouteReport

const buildRoute = (result: RouteResult, finishedAtMs: number) =>
  routeEntry({ name: 'Old Road', traps: [] }, { result, traps: [], ridingSeconds: 700 }, routeReport, finishedAtMs)

function fakeFiles(failWrites = false) {
  const written = new Map<string, Uint8Array>()
  const files: RideFiles = {
    write: async (name, bytes) => { if (failWrites) throw new Error('disk full'); written.set(name, bytes) },
    uri: async (name) => `file:///rides/${name}`,
    read: async (name) => written.get(name)!,
    has: async (name) => written.has(name),
    remove: async (name) => { written.delete(name) },
  }
  return { files, written }
}

beforeEach(() => AsyncStorage.clear())

describe('entry builders', () => {
  it('keeps a Forfeited Ride Forfeited, with the Rep it kept', () => {
    const ride = { type: 'Threshold', records: [{ passed: true }, { passed: false }], minutesRidden: 20, repScale: 1, forfeited: true } as RideResult
    expect(trainingEntry(ride, { ...earnings(300), depthBefore: 4, depthAfter: 5, bossWon: false } as RideReport, 5)).toMatchObject({
      kind: 'training', forfeited: true, passes: 1, challenges: 2, depth: 4, rep: 300, minutesRidden: 20, averageWatts: null, fitFile: null,
    })
    expect(buildRoute({ ...route, finishSeconds: null }, 5)).toMatchObject({ kind: 'route', finishSeconds: null })
  })

  it('records a Race left early as unfinished, with riding time including its warm-up, with the recorded average', () => {
    const race = { track: 'furnace', laps: 2, finished: false, place: 3, seconds: 90, warmupSeconds: 30, standings: [{}, {}, {}, {}], recording: recording([100, 200, 300]) } as unknown as RaceResult
    expect(raceEntry(race, earnings(10), 5)).toMatchObject({ kind: 'race', finished: false, place: 3, fieldSize: 4, minutesRidden: 2, averageWatts: 200 })
  })
})

describe('saveRide and loadRides', () => {
  it('lists Rides newest first and writes the FIT file the entry names', async () => {
    const { files, written } = fakeFiles()
    const older = buildRoute(route, Date.UTC(2026, 11, 18, 9))
    const newer = trainingEntry({ type: 'Endurance', records: [], minutesRidden: 30, repScale: 1, forfeited: false } as RideResult, { ...earnings(5), depthBefore: 1, depthAfter: 1, bossWon: false } as RideReport, Date.UTC(2026, 11, 19, 9))
    await saveRide(newer, recording([150, 160]), files)
    await saveRide(older, undefined, files)
    const rides = await loadRides()
    expect(rides.map((r) => r.id)).toEqual([newer.id, older.id])
    expect(rides[0]!.fitFile).not.toBeNull()
    expect(rides[1]!.fitFile).toBeNull()
    const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(Uint8Array.from(written.get(rides[0]!.fitFile!)!).buffer)
    expect(fit.records).toHaveLength(2)
  })

  it('saves the same trainer distance in history and the exported FIT totals', async () => {
    const { files, written } = fakeFiles()
    const data = recording([150, 160])
    const ride: RideResult = {
      type: 'Endurance', records: [], minutesRidden: 1, repScale: 1, forfeited: true,
      trainerActiveSeconds: 2.25, trainerDistanceMeters: 21,
      recording: { ...data, distanceMeters: 21, samples: data.samples.map((s, i) => ({ ...s, distanceMeters: i * 12 })) },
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
    const common = { shieldUsed: false, bumped: false, isBoss: false, raceWon: false, bonusRep: 0, repMultiplier: 1 }
    const records: RideResult['records'] = [
      { ...common, passed: true, grade: 'Cyan', streak: 1 },
      { ...common, passed: false, grade: 'Grey', streak: 0 },
    ]
    const ride = { type: 'Threshold', records, minutesRidden: 30, repScale: 1, forfeited: false, recording: recording([120, 180]) } as RideResult
    const report = { ...earnings(300), depthBefore: 4, depthAfter: 5, bossWon: true, chainAfter: 3 } as RideReport

    await saveRide(trainingEntry(ride, report, 1_000), ride.recording, fakeFiles().files)

    const [saved] = await loadRides()
    expect(saved).toMatchObject({ kind: 'training', averageWatts: 150, summary: { ride: { records }, report: { depthAfter: 5, chainAfter: 3 } } })
    expect(saved).not.toHaveProperty('summary.ride.recording')
  })

  it('still opens a row saved before summaries were stored', async () => {
    const legacy = {
      version: 1, id: 1_000, finishedAtMs: 1_000, kind: 'ramp',
      ftp: 250, minutesRidden: 20, rep: 40, averageWatts: null, fitFile: null,
    }
    await AsyncStorage.setItem('badDogBikes.ride.v1.1000', JSON.stringify(legacy))
    expect(await loadRides()).toEqual([legacy])
  })

  it('skips an entry it cannot read without hiding the others', async () => {
    await saveRide(buildRoute(route, 1_000), undefined, null)
    await AsyncStorage.setItem('badDogBikes.ride.v1.2000', '{not json')
    await AsyncStorage.setItem('badDogBikes.ride.v1.3000', JSON.stringify({ version: 1, id: 3000, kind: 'unicycle' }))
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
  const race = { track: 'furnace', laps: 2, lapMeters: 1000, finished: true, place: 2, seconds: 90, warmupSeconds: 0, cardsPlayed: 0, standings: [] } satisfies RaceResult
  const fastestRace = raceEntry({ ...race, lapTimes: [44, 46] }, earnings(40), 1700000010000)
  const fastestLap = raceEntry({ ...race, laps: 3, seconds: 145, lapTimes: [57, 39, 49] }, earnings(40), 1700000020000)
  const unfinished = raceEntry({ ...race, finished: false, lapTimes: [20] }, earnings(40), 1700000030000)
  await saveRide(fastestRace)
  await saveRide(fastestLap)
  await saveRide(unfinished)

  const rides = (await loadRides()).filter((ride) => [fastestRace.id, fastestLap.id, unfinished.id].includes(ride.id))
  expect(rides.find((ride) => ride.id === fastestLap.id)).toMatchObject({
    summary: { race: { lapTimes: [57, 39, 49] } },
  })
  expect(recordsFromRides(rides).raceLapBests).toEqual([{ ride: fastestLap, lap: 2, seconds: 39 }])
})

describe('keepRide', () => {
  const entry = buildRoute(route, Date.UTC(2026, 11, 19, 9))

  it('tells the rider when the entry cannot be saved, and keeps nothing', async () => {
    const tell = jest.fn()
    ;(AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('quota'))
    await keepRide(entry, undefined, tell)
    expect(tell).toHaveBeenCalledTimes(1)
    expect(tell.mock.calls[0]![0]).toBe('Ride not saved')
    expect(await loadRides()).toEqual([])
  })

  it('says nothing when the entry is saved', async () => {
    const tell = jest.fn()
    await keepRide(entry, undefined, tell)
    expect(tell).not.toHaveBeenCalled()
    expect(await loadRides()).toHaveLength(1)
  })
})
