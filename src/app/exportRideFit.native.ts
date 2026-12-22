import { buildRideFit, type RideRecording } from '../core/ride-fit'
import { deviceFiles } from './deviceFiles'

const fail = (error: unknown) => `Could not export the Ride: ${error instanceof Error ? error.message : 'unknown error'}`

async function share(uri: string, Sharing: typeof import('expo-sharing')) {
  await Sharing.shareAsync(uri, { mimeType: 'application/octet-stream', UTI: 'com.garmin.fit', dialogTitle: 'Export FIT' })
}

/** Writes the Ride to a cache file and opens the share sheet. Returns 'shared' or a user-facing error. */
export async function exportRideFit(ride: RideRecording): Promise<string> {
  try {
    const [{ File, Paths }, Sharing] = await Promise.all([
      import('expo-file-system'),
      import('expo-sharing'),
    ])
    if (ride.samples.length === 0) return 'This Ride recorded no data to export.'
    if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this device.'
    const { fileName, bytes } = buildRideFit(ride.startedAtMs, ride.samples, ride.pauses, ride.distanceMeters)
    const file = new File(Paths.cache, fileName)
    if (file.exists) file.delete()
    file.create()
    file.write(bytes)
    await share(file.uri, Sharing)
    return 'shared'
  } catch (error) {
    return fail(error)
  }
}

/** Opens the share sheet on a FIT file saved with a Ride in the Ride history. Returns 'shared' or a user-facing error. */
export async function shareSavedFit(fileName: string): Promise<string> {
  try {
    if (!deviceFiles) return 'This device cannot keep FIT files.'
    const Sharing = await import('expo-sharing')
    if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this device.'
    await share(await deviceFiles.uri(fileName), Sharing)
    return 'shared'
  } catch (error) {
    return fail(error)
  }
}
