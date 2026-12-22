import { createWebTrainerRadio } from './bluetooth-radio'
import { watchBluetoothIssue, type BluetoothWatch, type Page } from './bluetooth-support'
import type { TrainerRadio } from './trainer'

/** Web Bluetooth, where the browser has it. The native apps use radio.native.ts. */
export function createTrainerRadio(): TrainerRadio | null {
  const bluetooth = (globalThis.navigator as { bluetooth?: unknown } | undefined)?.bluetooth
  return bluetooth ? createWebTrainerRadio() : null
}

/** Watches why this browser cannot use Bluetooth, if it cannot. */
export const watchBluetooth: BluetoothWatch | undefined = (onChange) =>
  watchBluetoothIssue(
    {
      navigator: globalThis.navigator as Page['navigator'],
      isSecureContext: globalThis.isSecureContext,
      // A setting is changed somewhere else, so look again when the rider comes back to the page.
      onRecheck(callback) {
        window.addEventListener('focus', callback)
        document.addEventListener('visibilitychange', callback)
        return () => {
          window.removeEventListener('focus', callback)
          document.removeEventListener('visibilitychange', callback)
        }
      },
    },
    onChange,
  )
