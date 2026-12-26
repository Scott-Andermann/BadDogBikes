import { crc16, fitEpochMs, type FitPause } from './fit-export'
import type { RideSample } from './ride-fit'

const maxBytes = 8 * 1024 * 1024
const headerBytes = 14

const enumField = 0x00
const uint8 = 0x02
const uint16 = 0x84
const uint32 = 0x86
type Field = readonly [number: number, type: number]

const stamped: Field[] = [
  [253, uint32],
  [0, enumField],
  [1, enumField],
]
const record: Field[] = [
  [253, uint32],
  [7, uint16],
  [4, uint8],
  [3, uint8],
]
const summary: Field[] = [...stamped, [2, uint32], [7, uint32], [8, uint32], [254, uint16]]
const session: Field[] = [...summary, [5, enumField], [6, enumField], [25, uint16], [26, uint16]]

/** Each message `encodeFitActivity` writes, by global number. The second form of some added distance. */
const layouts: Record<number, readonly Field[][]> = {
  0: [
    [
      [0, enumField],
      [1, uint16],
      [2, uint16],
      [4, uint32],
    ],
  ],
  21: [stamped],
  20: [record, [...record, [5, uint32]]],
  19: [summary, [...summary, [9, uint32]]],
  18: [session, [...session, [9, uint32]]],
  34: [
    [
      [253, uint32],
      [0, uint32],
      [1, uint16],
      [2, enumField],
      [3, enumField],
      [4, enumField],
    ],
  ],
}

const sizeOf = (type: number) => (type === uint32 ? 4 : type === uint16 ? 2 : 1)

function littleEndian(bytes: Uint8Array, at: number, size: number): number {
  let value = 0
  for (let i = size - 1; i >= 0; i--) value = value * 256 + bytes[at + i]!
  return value
}

/** The message data, or null unless the header, the length and both checksums are right. */
function checkedData(file: Uint8Array): Uint8Array | null {
  if (file.length < headerBytes + 2 || file.length > maxBytes) return null
  if (file[0] !== headerBytes || String.fromCharCode(...file.subarray(8, 12)) !== '.FIT')
    return null
  const length = littleEndian(file, 4, 4)
  if (file.length !== headerBytes + length + 2) return null
  if (crc16(file.subarray(0, 12)) !== littleEndian(file, 12, 2)) return null
  const data = file.subarray(headerBytes, headerBytes + length)
  return crc16(data) === littleEndian(file, headerBytes + length, 2) ? data : null
}

/** A recording read back from its FIT file, to whole seconds. Null for any file this app did not write. */
export function readRideFit(
  file: Uint8Array,
): { samples: RideSample[]; pauses: FitPause[] } | null {
  const data = checkedData(file)
  if (!data) return null
  const defined: ({ global: number; size: number } | undefined)[] = []
  const samples: RideSample[] = []
  const pauses: FitPause[] = []
  let stoppedMs: number | null = null
  let at = 0
  while (at < data.length) {
    const head = data[at++]!
    const local = head & 0x0f
    if (head === (0x40 | local)) {
      // Reserved, little-endian, global number, field count, then three bytes a field.
      if (at + 5 > data.length || data[at] !== 0 || data[at + 1] !== 0) return null
      const global = littleEndian(data, at + 2, 2)
      const count = data[at + 4]!
      at += 5
      if (at + count * 3 > data.length) return null
      const fields = layouts[global]?.find(
        (layout) =>
          layout.length === count &&
          layout.every(
            ([number, type], i) =>
              data[at + i * 3] === number &&
              data[at + i * 3 + 1] === sizeOf(type) &&
              data[at + i * 3 + 2] === type,
          ),
      )
      if (!fields) return null
      at += count * 3
      defined[local] = { global, size: fields.reduce((sum, [, type]) => sum + sizeOf(type), 0) }
      continue
    }
    const message = head === local ? defined[local] : undefined
    if (!message || at + message.size > data.length) return null
    // Both messages read here start with the timestamp.
    const timestampMs = () => fitEpochMs + littleEndian(data, at, 4) * 1000
    if (message.global === 20) {
      const watts = littleEndian(data, at + 4, 2)
      const heartRate = data[at + 7]!
      samples.push(
        watts === 0xffff
          ? { timestampMs: timestampMs(), powerWatts: 0, cadenceRpm: 0, distanceOnly: true }
          : {
              timestampMs: timestampMs(),
              powerWatts: watts,
              cadenceRpm: data[at + 6]!,
              ...(heartRate !== 0xff && { heartRateBpm: heartRate }),
            },
      )
    } else if (message.global === 21 && data[at + 4] === 0) {
      // Timer events: 4 stops it, 0 starts it. The stop that ends the Ride has no start after it.
      if (data[at + 5] === 4) stoppedMs = timestampMs()
      else if (data[at + 5] === 0 && stoppedMs !== null) {
        pauses.push({ startMs: stoppedMs, endMs: timestampMs() })
        stoppedMs = null
      }
    }
    at += message.size
  }
  return { samples, pauses }
}
