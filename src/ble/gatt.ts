// Bluetooth identifiers and checks shared by the native and web radios.
const uuid = (id: string) => `0000${id}-0000-1000-8000-00805f9b34fb`

export const ftms = uuid('1826')
export const bikeData = uuid('2ad2')
export const controlPoint = uuid('2ad9')
export const feature = uuid('2acc')
export const heartRate = uuid('180d')
export const measurement = uuid('2a37')

const powerTargetSetting = 1 << 3
const indoorBikeSimulation = 1 << 13

/**
 * Whether an FTMS Feature value lists the target settings a Ride needs: power and simulated slope.
 * A value shorter than the two 32-bit fields means unsupported.
 */
export function supportsPowerAndSlope(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false
  const required = powerTargetSetting | indoorBikeSimulation
  const settings = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true)
  return (settings & required) === required
}
