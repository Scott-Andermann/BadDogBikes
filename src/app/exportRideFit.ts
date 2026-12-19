import { buildRideFit } from '../core/ride-fit'
import type { TrainerTelemetry } from '../core/trainer-link'

/** Writes the Ride to a cache file and opens the share sheet. Returns 'shared' or a user-facing error. */
export async function exportRideFit(ride: {
  startedAtMs: number
  samples: readonly TrainerTelemetry[]
}): Promise<string> {
  try {
    const [{ File, Paths }, Sharing] = await Promise.all([
      import('expo-file-system'),
      import('expo-sharing'),
    ])
    if (ride.samples.length === 0) return 'This Ride recorded no data to export.'
    if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this device.'
    const { fileName, bytes } = buildRideFit(ride.startedAtMs, ride.samples)
    const file = new File(Paths.cache, fileName)
    if (file.exists) file.delete()
    file.create()
    file.write(bytes)
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/octet-stream',
      UTI: 'com.garmin.fit',
      dialogTitle: 'Export FIT',
    })
    return 'shared'
  } catch (error) {
    return `Could not export the Ride: ${error instanceof Error ? error.message : 'unknown error'}`
  }
}
