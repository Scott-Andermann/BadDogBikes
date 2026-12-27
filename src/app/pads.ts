import { Platform } from 'react-native'

/**
 * Whether this build may ride without a trainer, on the on-screen pads or a simulated rider, and shows Demo controls.
 * Their watts are made up, so only development builds and web exports made with EXPO_PUBLIC_PADS=1 do. A native
 * release never does, whatever its environment says. Bundle such an export with --clear: Metro caches the value.
 */
export const padsAllowed =
  __DEV__ || (Platform.OS === 'web' && process.env.EXPO_PUBLIC_PADS === '1')
