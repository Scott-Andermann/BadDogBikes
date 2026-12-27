import { buildRideFit, type RideRecording } from '../core/ride-fit'
import { deviceFiles } from './deviceFiles'
import type { RideFiles } from './rideHistory'

const mimeType = 'application/octet-stream'
/** The only names the app makes: `fitFileName` for a saved Ride, `buildRideFit` for one still in memory. */
const appFileName = /^badDogBikes-\d{4}-\d{2}-\d{2}(-\d{6})?\.fit$/
/** Long enough for the browser to have picked the file up. */
const revokeAfterMs = 1000

/** What the browser does for a download; replaced in tests. */
export type Downloader = {
  createUrl(bytes: Uint8Array, mimeType: string): string
  start(url: string, fileName: string): void
  revoke(url: string): void
}

const browser: Downloader = {
  createUrl: (bytes, type) => URL.createObjectURL(new Blob([bytes as BlobPart], { type })),
  start(url, fileName) {
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  },
  revoke: (url) => URL.revokeObjectURL(url),
}

const fail = (error: unknown) =>
  `Could not export the Ride: ${error instanceof Error ? error.message : 'unknown error'}`

/** Hands the browser a file to save. */
export function download(
  fileName: string,
  bytes: Uint8Array,
  host: Downloader = browser,
  type: string = mimeType,
) {
  const url = host.createUrl(bytes, type)
  try {
    host.start(url, fileName)
  } finally {
    setTimeout(() => host.revoke(url), revokeAfterMs)
  }
}

/** Downloads the Ride as a FIT file. Returns 'shared' or a user-facing error. */
export async function downloadRideFit(
  ride: RideRecording,
  host: Downloader = browser,
): Promise<string> {
  try {
    if (ride.samples.length === 0) return 'This Ride recorded no data to export.'
    const { fileName, bytes } = buildRideFit(
      ride.startedAtMs,
      ride.samples,
      ride.pauses,
      ride.distanceMeters,
    )
    download(fileName, bytes, host)
    return 'shared'
  } catch (error) {
    return fail(error)
  }
}

/** Downloads a FIT file kept with a Ride in the Ride history. Returns 'shared' or a user-facing error. */
export async function downloadSavedFit(
  fileName: string,
  files: RideFiles | null = deviceFiles,
  host: Downloader = browser,
): Promise<string> {
  try {
    if (!files) return 'This browser cannot keep FIT files.'
    if (!appFileName.test(fileName)) throw new Error('that is not a file this app made')
    download(fileName, await files.read(fileName), host)
    return 'shared'
  } catch (error) {
    return fail(error)
  }
}
