import { requireOptionalNativeModule } from 'expo'

const native = requireOptionalNativeModule<{ isOn(): Promise<boolean> }>('SilentMode')

/** Whether the iPhone is in Silent Mode. False where it can't be told: on other platforms, and in builds without the module. Takes up to half a second. */
export const silentModeOn = async (): Promise<boolean> => {
  try {
    return (await native?.isOn()) ?? false
  } catch {
    return false
  }
}
