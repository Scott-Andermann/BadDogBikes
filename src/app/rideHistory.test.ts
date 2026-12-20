import AsyncStorage from '@react-native-async-storage/async-storage'
import FitParser from 'fit-file-parser'
import type { Earnings, RaceResult, RideReport, RideResult, RouteReport } from './profile'
import { loadRides, raceEntry, routeEntry, saveRide, trainingEntry, type RideFiles } from './rideHistory'

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

const earnings = (total: number) => ({ rep: { total } }) as Earnings
const recording = (watts: number[]) => ({
  startedAtMs: Date.UTC(2026, 11, 19, 8),
  samples: watts.map((powerWatts, i) => ({ timestampMs: Date.UTC(2026, 11, 19, 8) + i * 1000, powerWatts, cadenceRpm: 90 })),
  pauses: [],
})
const route = { routeId: 'gone', laps: 1, minutesRidden: 12, finishSeconds: 700, lengthMeters: 5000, climbMeters: 50 }
const routeReport = { ...earnings(40), isBest: false } as RouteReport

function fakeFiles(failWrites = false) {
  const written = new Map<string, Uint8Array>()
  const files: RideFiles = {
    write: async (name, bytes) => { if (failWrites) throw new Error('disk full'); written.set(name, bytes) },
    uri: async (name) => `file:///rides/${name}`,
  }
  return { files, written }
}

beforeEach(() => AsyncStorage.clear())

describe('entry builders', () => {
  it('keeps a Forfeited Ride Forfeited, with the Rep it kept', () => {
    const ride = { type: 'Threshold', records: [{ passed: true }, { passed: false }], minutesRidden: 20, forfeited: true } as RideResult
    expect(trainingEntry(ride, { ...earnings(300), depthBefore: 4, depthAfter: 5, bossWon: false } as RideReport, 5)).toMatchObject({
      kind: 'training', forfeited: true, passes: 1, challenges: 2, depth: 4, rep: 300, minutesRidden: 20, averageWatts: null, fitFile: null,
    })
    expect(routeEntry({ ...route, finishSeconds: null }, routeReport, 5)).toMatchObject({ kind: 'route', finishSeconds: null })
  })

  it('records a Race left early as unfinished, in minutes from its seconds, with the recorded average', () => {
    const race = { track: 'furnace', laps: 2, finished: false, place: 3, seconds: 90, standings: [{}, {}, {}, {}], recording: recording([100, 200, 300]) } as unknown as RaceResult
    expect(raceEntry(race, earnings(10), 5)).toMatchObject({ kind: 'race', finished: false, place: 3, fieldSize: 4, minutesRidden: 1.5, averageWatts: 200 })
  })
})

describe('saveRide and loadRides', () => {
  it('lists Rides newest first and writes the FIT file the entry names', async () => {
    const { files, written } = fakeFiles()
    const older = routeEntry(route, routeReport, Date.UTC(2026, 11, 18, 9))
    const newer = trainingEntry({ type: 'Endurance', records: [], minutesRidden: 30, forfeited: false } as RideResult, { ...earnings(5), depthBefore: 1, depthAfter: 1, bossWon: false } as RideReport, Date.UTC(2026, 11, 19, 9))
    await saveRide(newer, recording([150, 160]), files)
    await saveRide(older, undefined, files)
    const rides = await loadRides()
    expect(rides.map((r) => r.id)).toEqual([newer.id, older.id])
    expect(rides[0]!.fitFile).not.toBeNull()
    expect(rides[1]!.fitFile).toBeNull()
    const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(Uint8Array.from(written.get(rides[0]!.fitFile!)!).buffer)
    expect(fit.records).toHaveLength(2)
  })

  it('skips an entry it cannot read without hiding the others', async () => {
    await saveRide(routeEntry(route, routeReport, 1_000), undefined, null)
    await AsyncStorage.setItem('badDogBikes.ride.v1.2000', '{not json')
    await AsyncStorage.setItem('badDogBikes.ride.v1.3000', JSON.stringify({ version: 1, id: 3000, kind: 'unicycle' }))
    expect((await loadRides()).map((r) => r.id)).toEqual([1_000])
  })

  it('still saves the entry, without a file, when the FIT file cannot be written', async () => {
    const { files } = fakeFiles(true)
    expect(await saveRide(routeEntry(route, routeReport, 1_000), recording([100]), files)).toBe(true)
    expect((await loadRides())[0]).toMatchObject({ id: 1_000, fitFile: null })
  })

  it('tells the caller when the entry itself cannot be saved', async () => {
    // The mock's own implementation stays; only the next write fails.
    const setItem = AsyncStorage.setItem as jest.Mock
    setItem.mockRejectedValueOnce(new Error('full'))
    expect(await saveRide(routeEntry(route, routeReport, 1_000), undefined, null)).toBe(false)
  })

  it('gives two Rides on one day separate files', async () => {
    const { files, written } = fakeFiles()
    const first = routeEntry(route, routeReport, new Date(2026, 11, 19, 8, 0, 0).getTime())
    const second = routeEntry(route, routeReport, new Date(2026, 11, 19, 17, 30, 0).getTime())
    await saveRide(first, recording([100]), files)
    await saveRide(second, recording([200]), files)
    const rides = await loadRides()
    const [b, a] = rides
    expect(a!.fitFile).not.toBe(b!.fitFile)
    expect(written.size).toBe(2)
  })
})
