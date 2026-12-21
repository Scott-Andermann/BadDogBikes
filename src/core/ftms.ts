export interface IndoorBikeData {
  speedKph?: number
  cadenceRpm?: number
  totalDistanceMeters?: number
  watts?: number
  heartRateBpm?: number
}

// FTMS 1.0.1 §4.9, Table 4.10. Widths in flag order from Average Speed
// through Remaining Time. GSS §3.139 specifies one byte for Resistance Level
// and five for the three Expended Energy fields.
const indoorBikeFieldWidths = [2, 2, 2, 3, 1, 2, 2, 5, 1, 1, 2, 2]

export function parseIndoorBikeData(bytes: Uint8Array): IndoorBikeData | null {
  if (bytes.length < 2) return null
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const flags = data.getUint16(0, true)
  const sample: IndoorBikeData = {}
  let offset = 2

  // A notification with More Data set omits Instantaneous Speed.
  if ((flags & 1) === 0) {
    if (bytes.length < 4) return null
    sample.speedKph = data.getUint16(offset, true) / 100
    offset += 2
  }

  for (const [index, width] of indoorBikeFieldWidths.entries()) {
    const bit = index + 1
    if ((flags & (1 << bit)) === 0) continue
    if (offset + width > bytes.length) return null

    switch (bit) {
      case 2:
        sample.cadenceRpm = data.getUint16(offset, true) / 2
        break
      case 4:
        sample.totalDistanceMeters =
          data.getUint16(offset, true) + data.getUint8(offset + 2) * 65536
        break
      case 6:
        sample.watts = data.getInt16(offset, true)
        break
      case 9:
        sample.heartRateBpm = data.getUint8(offset)
        break
    }
    offset += width
  }

  return offset === bytes.length ? sample : null
}

// HRS 1.0 §3.1.1. Validate optional field lengths before returning bpm.
export function parseHeartRateMeasurement(bytes: Uint8Array): number | null {
  if (bytes.length < 2) return null
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const flags = data.getUint8(0)
  const wide = (flags & 1) !== 0
  const fixedLength = 1 + (wide ? 2 : 1) + ((flags & 0x08) !== 0 ? 2 : 0)
  const remaining = bytes.length - fixedLength
  const hasRrIntervals = (flags & 0x10) !== 0
  const validLength = hasRrIntervals ? remaining >= 2 && remaining % 2 === 0 : remaining === 0

  if (!validLength) return null
  return wide ? data.getUint16(1, true) : data.getUint8(1)
}

export interface ControlPointIndication {
  requestOpCode: number
  resultCode: number
  success: boolean
}

// FTMS 1.0.1 §4.16.4, Tables 4.23–4.24. Some procedures append response parameters.
export function parseControlPointIndication(bytes: Uint8Array): ControlPointIndication | null {
  const [responseOpCode, requestOpCode, resultCode] = bytes
  if (responseOpCode !== 0x80 || requestOpCode === undefined || resultCode === undefined) {
    return null
  }

  return { requestOpCode, resultCode, success: resultCode === 0x01 }
}

export type ControlPointCommand =
  | { type: 'requestControl' | 'reset' | 'startOrResume' | 'stop' | 'pause' }
  | { type: 'setTargetPower'; watts: number }
  | { type: 'setSimulationGrade'; slope: number }

// FTMS 1.0.1 §4.16.1–2. Reset restores control defaults and ends control permission.
export function encodeControlPointCommand(command: ControlPointCommand): Uint8Array {
  switch (command.type) {
    case 'requestControl':
      return Uint8Array.of(0x00)
    case 'reset':
      return Uint8Array.of(0x01)
    case 'startOrResume':
      return Uint8Array.of(0x07)
    case 'stop':
      return Uint8Array.of(0x08, 0x01)
    case 'pause':
      return Uint8Array.of(0x08, 0x02)
    case 'setSimulationGrade': {
      // No wind, with wattsUp's rolling resistance (0.004) and wind resistance (0.4).
      const bytes = Uint8Array.of(0x11, 0, 0, 0, 0, 40, 40)
      new DataView(bytes.buffer).setInt16(3, Math.round(command.slope * 10000), true)
      return bytes
    }
    case 'setTargetPower': {
      const { watts } = command
      if (!Number.isInteger(watts) || watts < -32768 || watts > 32767) {
        throw new RangeError('Target power must be a signed 16-bit integer in watts')
      }
      const bytes = Uint8Array.of(0x05, 0, 0)
      new DataView(bytes.buffer).setInt16(1, watts, true)
      return bytes
    }
  }
}
