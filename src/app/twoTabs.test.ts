import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Backup } from './backup'
import type { RideFiles } from './rideHistory'
import { newProfile } from './profile'

jest.mock('@react-native-async-storage/async-storage', () => {
  // Two tabs of one browser share its storage.
  const shared = globalThis as { tabStorage?: unknown }
  shared.tabStorage ??= require('@react-native-async-storage/async-storage/jest/async-storage-mock')
  return shared.tabStorage
})

/** Each tab runs its own copy of the app, with its own queue of turns. */
function openTab() {
  let tab!: typeof import('./backup') & typeof import('./rideHistory')
  jest.isolateModules(() => {
    tab = { ...require('./rideHistory'), ...require('./backup') }
  })
  return tab
}

/** The browser's Web Locks, for the one name the app asks for. */
function fakeLocks() {
  let last: Promise<unknown> = Promise.resolve()
  return {
    request(_name: string, work: () => Promise<unknown>) {
      const mine = last.then(work)
      last = mine.catch(() => {})
      return mine
    },
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const fit = 'badDogBikes-2026-12-20-080000.fit'
const ride = {
  version: 1,
  id: 1,
  finishedAtMs: Date.UTC(2026, 11, 20, 8),
  kind: 'training',
  fitFile: fit,
} as unknown as Backup['rides'][number]
const backup = {
  app: 'bad-dog-bikes-backup',
  version: 1,
  exportedAt: '2026-12-22T17:00:00.000Z',
  profile: newProfile(),
  rides: [ride],
} as Backup

const locks = () =>
  Object.defineProperty(navigator, 'locks', { configurable: true, value: fakeLocks() })

beforeEach(() => AsyncStorage.clear())
afterEach(() => delete (navigator as { locks?: unknown }).locks)

describe('two tabs', () => {
  it('keeps the file of a Ride being restored while another tab opens', async () => {
    locks()
    const restoring = openTab()
    // A file left from an earlier failed removal, which the backup brings back into use.
    await AsyncStorage.setItem('badDogBikes.fileRemovals.v1', JSON.stringify([fit]))
    const kept = new Set([fit])
    let writeEntries = () => {}
    const held = new Promise<void>((resolve) => {
      writeEntries = resolve
    })
    const files = {
      has: async (name: string) => kept.has(name),
      remove: async (name: string) => void kept.delete(name),
    } as unknown as RideFiles
    const slow = {
      ...files,
      has: async (name: string) => (await held, kept.has(name)),
    } as RideFiles

    const restored = restoring.restoreBackup(backup, {
      pendingSaves: Promise.resolve(),
      files: slow,
    })
    await flush()
    const opened = openTab().retryFileRemovals(files)
    await flush()
    writeEntries()

    expect(await restored).toMatchObject({ ok: true })
    await opened
    expect([...kept]).toEqual([fit])
  })

  it('lets the next tab in once a restore has finished removing files', async () => {
    locks()
    const restoring = openTab()
    const old = 'badDogBikes-2026-12-19-080000.fit'
    await AsyncStorage.setItem(
      restoring.keyPrefix + 2,
      JSON.stringify({ ...ride, id: 2, fitFile: old }),
    )
    const removed: string[] = []
    let finishRemoving = () => {}
    const held = new Promise<void>((resolve) => {
      finishRemoving = resolve
    })
    const files = {
      has: async () => true,
      remove: async (name: string) => {
        await held
        removed.push(name)
      },
    } as unknown as RideFiles

    // The restore answers without waiting for its files to go.
    expect(
      await restoring.restoreBackup(backup, { pendingSaves: Promise.resolve(), files }),
    ).toMatchObject({ ok: true })
    let opened = false
    const other = openTab()
      .retryFileRemovals({ ...files, remove: async () => {} })
      .then(() => {
        opened = true
      })
    await flush()
    expect(opened).toBe(false)
    finishRemoving()
    await other
    expect(removed).toContain(old)
  })
})
