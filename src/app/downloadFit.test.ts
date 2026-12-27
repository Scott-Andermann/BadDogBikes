import FitParser from 'fit-file-parser'
import { buildRideFit } from '../core/ride-fit'
import { downloadRideFit, downloadSavedFit, type Downloader } from './downloadFit'
import { fitFileName, type RideFiles } from './rideHistory'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const startedAtMs = Date.UTC(2026, 11, 19, 8)
const recording = {
  startedAtMs,
  samples: [150, 200, 250].map((powerWatts, i) => ({
    timestampMs: startedAtMs + i * 1000,
    powerWatts,
    cadenceRpm: 90,
  })),
  pauses: [],
}

function fakeBrowser() {
  const events: string[] = []
  const made: { url: string; bytes: Uint8Array; mimeType: string }[] = []
  const started: { url: string; fileName: string }[] = []
  const host: Downloader = {
    createUrl: (bytes, mimeType) => {
      const url = `blob:${made.length}`
      made.push({ url, bytes, mimeType })
      events.push('create')
      return url
    },
    start: (url, fileName) => {
      started.push({ url, fileName })
      events.push('start')
    },
    revoke: (url) => {
      events.push(`revoke ${url}`)
    },
  }
  return { host, events, made, started }
}

const decode = (bytes: Uint8Array) =>
  new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(
    Uint8Array.from(bytes).buffer,
  )

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('downloading a Ride from memory', () => {
  it('downloads a FIT file named by buildRideFit that decodes to the recorded samples', async () => {
    const { host, made, started } = fakeBrowser()
    expect(await downloadRideFit(recording, host)).toBe('shared')
    expect(started).toEqual([
      { url: made[0]!.url, fileName: buildRideFit(startedAtMs, recording.samples, []).fileName },
    ])
    expect(made[0]!.mimeType).toBe('application/octet-stream')
    expect((await decode(made[0]!.bytes)).records?.map((r) => r.power)).toEqual([150, 200, 250])
  })

  it('revokes the blob URL after the download has started, not before', async () => {
    const { host, events } = fakeBrowser()
    await downloadRideFit(recording, host)
    expect(events).toEqual(['create', 'start'])
    jest.runAllTimers()
    expect(events).toEqual(['create', 'start', 'revoke blob:0'])
  })

  it('revokes the blob URL even when the browser refuses to start the download', async () => {
    const { host, events } = fakeBrowser()
    host.start = () => {
      throw new Error('blocked')
    }
    expect(await downloadRideFit(recording, host)).toMatch(/^Could not export the Ride: blocked/)
    jest.runAllTimers()
    expect(events).toContain('revoke blob:0')
  })

  it('downloads nothing for a Ride that recorded no data', async () => {
    const { host, made } = fakeBrowser()
    expect(await downloadRideFit({ ...recording, samples: [] }, host)).toBe(
      'This Ride recorded no data to export.',
    )
    expect(made).toEqual([])
  })
})

describe('downloading a Ride from Ride history', () => {
  const name = fitFileName(Date.UTC(2026, 11, 19, 9))
  const filesWith = (stored: Record<string, Uint8Array>): RideFiles => ({
    write: async () => {},
    uri: async () => '',
    has: async (n) => n in stored,
    remove: async () => {},
    read: async (n) => {
      if (!(n in stored)) throw new Error('This browser no longer has that FIT file.')
      return stored[n]!
    },
  })

  it('downloads the stored file under its saved name', async () => {
    const bytes = buildRideFit(startedAtMs, recording.samples, []).bytes
    const { host, made, started } = fakeBrowser()
    expect(await downloadSavedFit(name, filesWith({ [name]: bytes }), host)).toBe('shared')
    expect(started[0]!.fileName).toBe(name)
    expect(Array.from(made[0]!.bytes)).toEqual(Array.from(bytes))
  })

  it('says so, and downloads nothing, when the browser no longer has the file', async () => {
    const { host, made } = fakeBrowser()
    expect(await downloadSavedFit(name, filesWith({}), host)).toMatch(/no longer has that FIT file/)
    expect(made).toEqual([])
  })

  it.each(['../../evil.html', 'notes.fit', `${name}\n.exe`, 'badDogBikes-<script>.fit'])(
    'never downloads under a name the app did not make: %s',
    async (bad) => {
      const { host, made } = fakeBrowser()
      const bytes = Uint8Array.from([1])
      expect(await downloadSavedFit(bad, filesWith({ [bad]: bytes }), host)).toMatch(
        /^Could not export the Ride/,
      )
      expect(made).toEqual([])
    },
  )

  it('says so when this browser keeps no files', async () => {
    const { host } = fakeBrowser()
    expect(await downloadSavedFit(name, null, host)).toBe('This browser cannot keep FIT files.')
  })
})
