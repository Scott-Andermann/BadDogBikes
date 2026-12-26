import { requireOptionalNativeModule } from 'expo'

const native = requireOptionalNativeModule<{ exclude(folderUri: string): Promise<void> }>(
  'RideBackupExclusion',
)

/** Keeps a folder out of the iPhone's backups. Does nothing on other platforms, where Android has its own rules, and in builds without the module. Never rejects. */
export const excludeFromBackup = async (folderUri: string): Promise<void> => {
  try {
    await native?.exclude(folderUri)
  } catch {
    // The files still save; the next write tries again.
  }
}
