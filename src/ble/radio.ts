import { createWebTrainerRadio } from './bluetooth-radio'
import type { TrainerRadio } from './trainer'

/** Web Bluetooth, where the browser has it. The native apps use radio.native.ts. */
export function createTrainerRadio(): TrainerRadio | null {
  const bluetooth = (globalThis.navigator as { bluetooth?: unknown } | undefined)?.bluetooth
  return bluetooth ? createWebTrainerRadio() : null
}
