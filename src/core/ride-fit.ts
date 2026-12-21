import { encodeFitActivity, type FitPause } from './fit-export'
import type { TrainerTelemetry } from './trainer-link'

const minimumDurationMs = 1000

export type RideSample = TrainerTelemetry & { distanceMeters?: number; distanceOnly?: boolean }

/** What a Ride leaves behind for export. All times are on one clock. */
export type RideRecording = Readonly<{
  startedAtMs: number
  samples: readonly RideSample[]
  distanceMeters?: number
  pauses: readonly FitPause[]
}>

export type RideFit = Readonly<{ fileName: string; bytes: Uint8Array }>

/**
 * Turn a Ride's sample log into a FIT file. Sample timestamps may come from a
 * relative clock (the simulated one starts at 0), so they are re-anchored so the
 * first sample lands on `startedAtMs`, a real Unix time.
 */
export function buildRideFit(
  startedAtMs: number,
  samples: readonly RideSample[],
  pauses: readonly FitPause[] = [],
  distanceMeters?: number,
): RideFit {
  const ordered = [...samples].sort((a, b) => a.timestampMs - b.timestampMs)
  const first = ordered[0]
  const last = ordered[ordered.length - 1]
  if (!first || !last) throw new RangeError('This Ride has no samples to export')

  const offset = startedAtMs - first.timestampMs
  const endMs = Math.max(last.timestampMs + offset, startedAtMs + minimumDurationMs)
  const bytes = encodeFitActivity({
    startMs: startedAtMs,
    endMs,
    distanceMeters,
    samples: ordered.map((sample) => ({ ...sample, timestampMs: sample.timestampMs + offset })),
    pauses: pauses
      .map((pause) => ({
        startMs: Math.max(startedAtMs, pause.startMs + offset),
        endMs: Math.min(endMs, pause.endMs + offset),
      }))
      .filter((pause) => pause.endMs > pause.startMs),
  })
  return { fileName: `badDogBikes-${new Date(startedAtMs).toISOString().slice(0, 10)}.fit`, bytes }
}
