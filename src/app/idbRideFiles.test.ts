import AsyncStorage from '@react-native-async-storage/async-storage'
import FitParser from 'fit-file-parser'
import { createIdbRideFiles } from './idbRideFiles'
import { loadRides, saveRide, trainingEntry } from './rideHistory'
import type { RideReport, RideResult } from './profile'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

/** Just enough of IndexedDB for one object store, with the three ways a browser can refuse. */
type Behaviour = 'works' | 'open-error' | 'blocked' | 'never-opens' | 'full' | 'slow-write'

type Loose = {
  result?: unknown
  error?: Error
  onsuccess?: () => void
  onerror?: () => void
  onblocked?: () => void
  onupgradeneeded?: () => void
  oncomplete?: () => void
  onabort?: () => void
  [member: string]: unknown
}

function fakeIndexedDb(behaviour: Behaviour) {
  const stored = new Map<string, unknown>()
  /** A slow browser's writes, held until the test lets them land. An aborted one never does. */
  const waiting: (() => void)[] = []
  const later = (fn: () => void) => void Promise.resolve().then(fn)
  const factory = {
    open() {
      const request: Loose = {}
      later(() => {
        if (behaviour === 'never-opens') return
        if (behaviour === 'open-error') {
          request.error = new Error('SecurityError')
          request.onerror?.()
          return
        }
        if (behaviour === 'blocked') {
          request.onblocked?.()
          return
        }
        request.result = {
          createObjectStore() {},
          close() {},
          transaction() {
            const t: Loose = {}
            let over = false
            t.abort = () => {
              if (over) throw new Error('InvalidStateError')
              over = true
              t.onabort?.()
            }
            t.objectStore = () => ({
              put(value: unknown, key: string) {
                const req: Loose = {}
                later(() => {
                  if (behaviour === 'full') {
                    t.error = new Error('QuotaExceededError')
                    t.onabort?.()
                    return
                  }
                  const land = () => {
                    if (over) return
                    over = true
                    stored.set(key, value)
                    t.oncomplete?.()
                  }
                  if (behaviour === 'slow-write') waiting.push(land)
                  else land()
                })
                return req
              },
              get(key: string) {
                const req: Loose = {}
                later(() => {
                  req.result = stored.get(key)
                  t.oncomplete?.()
                })
                return req
              },
              count(key: string) {
                const req: Loose = {}
                later(() => {
                  req.result = stored.has(key) ? 1 : 0
                  t.oncomplete?.()
                })
                return req
              },
              delete(key: string) {
                const req: Loose = {}
                later(() => {
                  stored.delete(key)
                  t.oncomplete?.()
                })
                return req
              },
            })
            return t
          },
        }
        request.onupgradeneeded?.()
        request.onsuccess?.()
      })
      return request
    },
  }
  return {
    factory: factory as unknown as IDBFactory,
    stored,
    land: () => waiting.splice(0).forEach((write) => write()),
  }
}

const bytes = Uint8Array.from([14, 16, 1, 2, 3])

describe('IndexedDB ride files', () => {
  it('keeps a file by name, and can say whether it is there, read it back and delete it', async () => {
    const { factory } = fakeIndexedDb('works')
    const files = createIdbRideFiles(() => factory)
    expect(await files.has('a.fit')).toBe(false)
    await files.write('a.fit', bytes)
    expect(await files.has('a.fit')).toBe(true)
    expect(await files.has('b.fit')).toBe(false)
    expect(Array.from(await files.read('a.fit'))).toEqual([14, 16, 1, 2, 3])
    await files.remove('a.fit')
    expect(await files.has('a.fit')).toBe(false)
  })

  it('refuses to read a file that is not there', async () => {
    const files = createIdbRideFiles(() => fakeIndexedDb('works').factory)
    await expect(files.read('gone.fit')).rejects.toThrow()
  })

  it.each([
    ['missing', undefined],
    ['refused', fakeIndexedDb('open-error').factory],
    ['blocked', fakeIndexedDb('blocked').factory],
    ['full', fakeIndexedDb('full').factory],
  ])('rejects writes when IndexedDB is %s', async (_name, factory) => {
    const files = createIdbRideFiles(() => factory)
    await expect(files.write('a.fit', bytes)).rejects.toThrow()
  })

  it('works again in place once a refusal is fixed', async () => {
    let factory = fakeIndexedDb('blocked').factory
    const files = createIdbRideFiles(() => factory)
    await expect(files.write('a.fit', bytes)).rejects.toThrow()
    factory = fakeIndexedDb('works').factory
    await expect(files.write('a.fit', bytes)).resolves.toBeUndefined()
  })

  it('rejects instead of hanging when IndexedDB never answers, and works again once it does', async () => {
    jest.useFakeTimers()
    try {
      let factory = fakeIndexedDb('never-opens').factory
      const files = createIdbRideFiles(() => factory, 1000)
      const write = files.write('a.fit', bytes)
      const outcome = expect(write).rejects.toThrow()
      await jest.advanceTimersByTimeAsync(1000)
      await outcome
      factory = fakeIndexedDb('works').factory
      await expect(files.write('a.fit', bytes)).resolves.toBeUndefined()
    } finally {
      jest.useRealTimers()
    }
  })

  it.each<Behaviour>(['slow-write', 'works'])(
    'never stores a file it has reported as failed (%s, after a slow start)',
    async (behaviour) => {
      jest.useFakeTimers()
      try {
        const db = fakeIndexedDb(behaviour)
        // A browser that takes its time to open, then answers after the app has given up.
        const slowToOpen = behaviour === 'works'
        const factory = {
          open() {
            const request = db.factory.open('any') as unknown as Loose
            if (!slowToOpen) return request
            const late: Loose = {}
            request.onsuccess = () => {
              setTimeout(() => {
                late.result = request.result
                late.onsuccess?.()
              }, 2000)
            }
            return late
          },
        } as unknown as IDBFactory
        const files = createIdbRideFiles(() => factory, 1000)
        const outcome = expect(files.write('a.fit', bytes)).rejects.toThrow()
        await jest.advanceTimersByTimeAsync(1000)
        await outcome
        db.land()
        await jest.advanceTimersByTimeAsync(2000)
        expect([...db.stored.keys()]).toEqual([])
      } finally {
        jest.useRealTimers()
      }
    },
  )
})

describe('saving a Ride to the browser', () => {
  const recording = {
    startedAtMs: Date.UTC(2026, 11, 19, 8),
    samples: [150, 200, 250].map((powerWatts, i) => ({
      timestampMs: Date.UTC(2026, 11, 19, 8) + i * 1000,
      powerWatts,
      cadenceRpm: 90,
    })),
    pauses: [],
  }
  const entry = trainingEntry(
    {
      type: 'Endurance',
      records: [],
      minutesRidden: 30,
      repScale: 1,
      forfeited: false,
    } as unknown as RideResult,
    { rep: { total: 5 }, depthBefore: 1, depthAfter: 1, bossWon: false } as unknown as RideReport,
    Date.UTC(2026, 11, 19, 9),
  )
  beforeEach(() => AsyncStorage.clear())

  it('keeps a FIT file that decodes to the recorded samples, and the history entry names it', async () => {
    const files = createIdbRideFiles(() => fakeIndexedDb('works').factory)
    expect(await saveRide(entry, recording, files)).toBe(true)
    const [saved] = await loadRides()
    const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(
      Uint8Array.from(await files.read(saved!.fitFile!)).buffer,
    )
    expect(fit.records?.map((r) => r.power)).toEqual([150, 200, 250])
  })

  it.each<[string, () => IDBFactory | undefined]>([
    ['missing', () => undefined],
    ['refused', () => fakeIndexedDb('open-error').factory],
    ['blocked', () => fakeIndexedDb('blocked').factory],
    ['full', () => fakeIndexedDb('full').factory],
  ])('still saves the Ride, with no stored file, when IndexedDB is %s', async (_name, factory) => {
    expect(await saveRide(entry, recording, createIdbRideFiles(factory))).toBe(true)
    const rides = await loadRides()
    expect(rides).toHaveLength(1)
    expect(rides[0]!.fitFile).toBeNull()
  })
})
