import type { RideFiles } from './rideHistory'

const folder = 'rides'

/** The phone's document folder. */
export const deviceFiles: RideFiles | null = {
  async write(name, bytes) {
    const { Directory, File, Paths } = await import('expo-file-system')
    new Directory(Paths.document, folder).create({ idempotent: true, intermediates: true })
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
