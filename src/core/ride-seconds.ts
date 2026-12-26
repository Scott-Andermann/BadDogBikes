import type { RideRecording, RideSample, SampleContext } from './ride-fit'
import { maxCountedWatts } from './ride-metrics'

export type RideSecond = SampleContext & {
  /** Ridden seconds from the start; pauses take no time. */
  t: number
  watts: number | null
  cadenceRpm: number | null
  heartRateBpm: number | null
  /** True on the first row after a pause, or after more than 3 s of silence. */
  broken?: true
}

/** A longer silence than this is a lost connection, not a late sample. */
export const maxFilledGapSeconds = 3
const second = (sample: RideSample) => Math.floor(sample.timestampMs / 1000)

/** A recording as one row per ridden second, which is what the charts and ride numbers read. */
export const rideSeconds = (recording: RideRecording): RideSecond[] => timeline(recording).rows

/**
 * Turns a wall-clock time, such as a moment's, into a row's `t`. A time with no row (a pause or a dropout) takes the
 * next row's, and one after the last row takes the last `t` + 1.
 */
export function rideClock(recording: RideRecording): (atMs: number) => number {
  const { seconds } = timeline(recording)
  return (atMs) => {
    const i = seconds.findIndex((at) => at >= Math.floor(atMs / 1000))
    return i < 0 ? seconds.length : i
  }
}

/** The rows, and the wall-clock second each one stands for. */
function timeline(recording: RideRecording) {
  const rows: RideSecond[] = []
  const seconds: number[] = []
  let previous: RideSample | undefined
  for (const sample of recording.samples) {
    const { timestampMs, powerWatts, cadenceRpm, heartRateBpm, distanceOnly, ...context } = sample
    // The recorder's own figure, not something the game knew.
    delete context.distanceMeters
    let broken = false
    if (previous) {
      const after = previous.timestampMs
      const gap = second(sample) - second(previous)
      // A short pause leaves no silence to go by, so the pauses are checked too.
      broken =
        gap > maxFilledGapSeconds ||
        recording.pauses.some((pause) => pause.startMs >= after && pause.endMs <= timestampMs)
      const last = rows[rows.length - 1]!
      if (!broken)
        for (let missed = 1; missed < gap; missed++) {
          rows.push({ ...last, t: rows.length, broken: undefined })
          seconds.push(second(previous) + missed)
        }
    }
    rows.push({
      ...context,
      t: rows.length,
      // A distance-only sample is a copy of the one before: its readings were never sent.
      watts: distanceOnly || powerWatts > maxCountedWatts ? null : powerWatts,
      cadenceRpm: distanceOnly ? null : cadenceRpm,
      heartRateBpm: distanceOnly ? null : (heartRateBpm ?? null),
      ...(broken && { broken }),
    })
    seconds.push(second(sample))
    previous = sample
  }
  return { rows, seconds }
}
