import { excludeFromBackup } from '../../modules/ride-backup-exclusion'
import type { RideFiles } from './rideHistory'

const folder = 'rides'

/** The phone's document folder. */
export const deviceFiles: RideFiles | null = {
  async write(name, bytes) {
    const { Directory, File, Paths } = await import('expo-file-system')
    const rides = new Directory(Paths.document, folder)
    rides.create({ idempotent: true, intermediates: true })
    await excludeFromBackup(rides.uri)
    const file = new File(Paths.document, folder, name)
    if (file.exists) file.delete()
    file.create()
    file.write(bytes)
  },
  async uri(name) {
    const { File, Paths } = await import('expo-file-system')
    return new File(Paths.document, folder, name).uri
  },
  async read(name) {
    const { File, Paths } = await import('expo-file-system')
    return new Uint8Array(await new File(Paths.document, folder, name).arrayBuffer())
  },
  async has(name) {
    const { File, Paths } = await import('expo-file-system')
    return new File(Paths.document, folder, name).exists
  },
  async remove(name) {
    const { File, Paths } = await import('expo-file-system')
    const file = new File(Paths.document, folder, name)
    if (file.exists) file.delete()
  },
}

/** Once at launch, for a folder an earlier version of the app made. Never rejects. */
export async function excludeRidesFromBackup(): Promise<void> {
  try {
    const { Directory, Paths } = await import('expo-file-system')
    const rides = new Directory(Paths.document, folder)
    if (rides.exists) await excludeFromBackup(rides.uri)
  } catch {
    // The next launch or saved Ride tries again.
  }
}
