import type { RideSample } from './ride-fit'

export type FitActivity = Readonly<{
  startMs: number
  endMs: number
  samples: readonly RideSample[]
  distanceMeters?: number
  /** Stretches when the Ride was paused, in order, within the Ride. */
  pauses?: readonly FitPause[]
}>

export type FitPause = Readonly<{ startMs: number; endMs: number }>

export const fitEpochMs = Date.UTC(1989, 11, 31)
const maxUint32Value = 0xfffffffe
const enumField = 0x00
const uint8 = 0x02
const uint16 = 0x84
const uint32 = 0x86

type Field = readonly [number, number]
const timestamp: Field = [253, uint32]
const startTime: Field = [2, uint32]
const event: Field = [0, enumField]
const eventType: Field = [1, enumField]
const elapsedTime: Field = [7, uint32]
const timerTime: Field = [8, uint32]
const messageIndex: Field = [254, uint16]

function fieldSize(type: number): number {
  if (type === uint32) return 4
  if (type === uint16) return 2
  return 1
}

function appendLittleEndian(bytes: number[], value: number, size: number): void {
  for (let index = 0; index < size; index++) {
    bytes.push((value >>> (8 * index)) & 0xff)
  }
}

function defineMessage<const Fields extends readonly Field[]>(
  bytes: number[],
  local: number,
  global: number,
  fields: Fields,
) {
  bytes.push(0x40 | local, 0, 0)
  appendLittleEndian(bytes, global, 2)
  bytes.push(fields.length)
  for (const [number, type] of fields) bytes.push(number, fieldSize(type), type)

  return (values: { [Index in keyof Fields]: number }) => {
    bytes.push(local)
    values.forEach((value, index) => appendLittleEndian(bytes, value, fieldSize(fields[index]![1])))
  }
}

export function crc16(bytes: Iterable<number>): number {
  let crc = 0
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1
    }
  }
  return crc
}

function fitTimestamp(ms: number): number {
  const seconds = Math.floor((ms - fitEpochMs) / 1000)
  if (!Number.isSafeInteger(ms) || seconds < 0x10000000 || seconds > maxUint32Value) {
    throw new RangeError(
      'Timestamp must be a Unix millisecond value in the FIT absolute date range',
    )
  }
  return seconds
}

function fitDistance(meters?: number): number {
  return meters === undefined ? 0xffffffff : sensorValue(meters * 100, maxUint32Value, 'Distance')
}

function sensorValue(value: number, max: number, name: string): number {
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`)
  }
  return Math.round(value)
}

export function encodeFitActivity({
  startMs,
  endMs,
  samples,
  pauses = [],
  distanceMeters,
}: FitActivity): Uint8Array {
  const start = fitTimestamp(startMs)
  const end = fitTimestamp(endMs)
  const duration = endMs - startMs
  if (duration <= 0 || duration > maxUint32Value) {
    throw new RangeError(
      'Ride duration must be positive and fit in the FIT millisecond timer field',
    )
  }
  if (samples.length === 0) throw new RangeError('A FIT activity requires at least one sample')

  const data: number[] = []
  const fileId = defineMessage(data, 0, 0, [
    [0, enumField],
    [1, uint16],
    [2, uint16],
    [4, uint32],
  ])
  fileId([4, 255, 0, start]) // Activity file, development manufacturer.
  const timer = defineMessage(data, 1, 21, [timestamp, event, eventType])
  timer([start, 0, 0]) // Timer start.
  const record = defineMessage(data, 2, 20, [
    timestamp,
    [7, uint16],
    [4, uint8],
    [3, uint8],
    [5, uint32],
  ])
  const events = pauses.flatMap((pause) => [
    { atMs: pause.startMs, type: 4 }, // Timer stop_all.
    { atMs: pause.endMs, type: 0 }, // Timer start.
  ])
  let previousMs = startMs
  for (const sample of samples) {
    while (events[0] && events[0].atMs <= sample.timestampMs) {
      const { atMs, type } = events.shift()!
      timer([fitTimestamp(atMs), 0, type])
    }
    if (sample.timestampMs < previousMs || sample.timestampMs > endMs) {
      throw new RangeError('Samples must be ordered and within the ride time range')
    }
    record([
      fitTimestamp(sample.timestampMs),
      sample.distanceOnly ? 0xffff : sensorValue(sample.powerWatts, 0xfffe, 'Power'),
      sample.distanceOnly ? 0xff : sensorValue(sample.cadenceRpm, 0xfe, 'Cadence'),
      sample.distanceOnly || sample.heartRateBpm === undefined
        ? 0xff
        : sensorValue(sample.heartRateBpm, 0xfe, 'Heart rate'),
      fitDistance(sample.distanceMeters),
    ])
    previousMs = sample.timestampMs
  }
  for (const { atMs, type } of events) timer([fitTimestamp(atMs), 0, type])
  timer([end, 0, 4]) // Timer stop_all.
  const riding = duration - pauses.reduce((sum, pause) => sum + pause.endMs - pause.startMs, 0)

  const summary = [timestamp, event, eventType, startTime, elapsedTime, timerTime] as const
  const lap = defineMessage(data, 3, 19, [...summary, messageIndex, [9, uint32]])
  lap([end, 9, 1, start, duration, riding, 0, fitDistance(distanceMeters)])
  const session = defineMessage(data, 4, 18, [
    ...summary,
    messageIndex,
    [5, enumField], // Sport.
    [6, enumField], // Sub-sport.
    [25, uint16], // First lap index.
    [26, uint16], // Number of laps.
    [9, uint32], // Total distance.
  ])
  session([end, 8, 1, start, duration, riding, 0, 2, 6, 0, 1, fitDistance(distanceMeters)])
  const activity = defineMessage(data, 5, 34, [
    timestamp,
    [0, uint32], // Total timer time.
    [1, uint16], // Number of sessions.
    [2, enumField], // Activity type.
    [3, enumField], // Event.
    [4, enumField], // Event type.
  ])
  activity([end, riding, 1, 0, 26, 1])

  const header = [14, 0x10, 0x00, 0x08] // FIT protocol 1.0, profile 20.48.
  appendLittleEndian(header, data.length, 4)
  header.push(0x2e, 0x46, 0x49, 0x54) // .FIT
  appendLittleEndian(header, crc16(header), 2)
  const footer: number[] = []
  appendLittleEndian(footer, crc16(data), 2) // A header with its CRC has zero CRC residue.
  const file = new Uint8Array(header.length + data.length + footer.length)
  file.set(header)
  file.set(data, header.length)
  file.set(footer, header.length + data.length)
  return file
}
