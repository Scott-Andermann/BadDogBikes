import { encodeFitActivity } from './fit-export'
import type { TrainerTelemetry } from './trainer-link'

const minimumDurationMs = 1000

export type RideFit = Readonly<{ fileName: string; bytes: Uint8Array }>

/**
 * Turn a Ride's sample log into a FIT file. Sample timestamps may come from a
 * relative clock (the simulated one starts at 0), so they are re-anchored so the
 * first sample lands on `startedAtMs`, a real Unix time.
 */
export function buildRideFit(startedAtMs: number, samples: readonly TrainerTelemetry[]): RideFit {
  const ordered = [...samples].sort((a, b) => a.timestampMs - b.timestampMs)
  const first = ordered[0]
  const last = ordered[ordered.length - 1]
  if (!first || !last) throw new RangeError('This Ride has no samples to export')

  const offset = startedAtMs - first.timestampMs
  const endMs = Math.max(last.timestampMs + offset, startedAtMs + minimumDurationMs)
  const bytes = encodeFitActivity({
    startMs: startedAtMs,
    endMs,
    samples: ordered.map((sample) => ({ ...sample, timestampMs: sample.timestampMs + offset })),
  })
  return { fileName: `badDogBikes-${new Date(startedAtMs).toISOString().slice(0, 10)}.fit`, bytes }
}
