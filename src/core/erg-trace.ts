export interface ErgTargetWrite {
  atMs: number
  watts: number
  // The capture must associate the procedure result with this write.
  indication?: { atMs: number; success: boolean }
}

export interface ErgPowerObservation {
  atMs: number
  watts: number | null
}

export interface ErgSettlingCriteria {
  toleranceWatts: number
  minimumObservations: number
  minimumDurationMs: number
  maximumGapMs: number
}

type Direction = 'rise' | 'fall'
type Outcome =
  { status: 'settled'; latencyMs: number } | { status: 'unconfirmed' | 'never-settled' }

type Transition = { direction: Direction; write: ErgTargetWrite; fromWatts: number } & Outcome

function summarize(transitions: Transition[], direction: Direction) {
  const latencies = transitions
    .flatMap((transition) =>
      transition.direction === direction && transition.status === 'settled'
        ? [transition.latencyMs]
        : [],
    )
    .sort((a, b) => a - b)
  const n = latencies.length
  const low = latencies[0]
  const high = latencies[n - 1]
  const lowerMiddle = latencies[Math.floor((n - 1) / 2)]
  const upperMiddle = latencies[Math.floor(n / 2)]
  return {
    n,
    medianMs:
      lowerMiddle === undefined || upperMiddle === undefined
        ? null
        : (lowerMiddle + upperMiddle) / 2,
    rangeMs: low === undefined || high === undefined ? null : ([low, high] as const),
  }
}

function settle(
  write: ErgTargetWrite,
  confirmedAtMs: number,
  endMs: number,
  observations: readonly ErgPowerObservation[],
  criteria: ErgSettlingCriteria,
): Outcome {
  let count = 0
  let startMs = 0
  let previousMs = -Infinity
  for (const { atMs, watts } of observations) {
    if (atMs < confirmedAtMs) continue
    if (atMs >= endMs) break
    if (
      watts === null ||
      !Number.isFinite(watts) ||
      Math.abs(watts - write.watts) > criteria.toleranceWatts
    ) {
      count = 0
      continue
    }
    if (atMs === previousMs && count > 0) continue
    if (atMs - previousMs > criteria.maximumGapMs) count = 0
    if (count === 0) startMs = atMs
    previousMs = atMs
    count++
    if (count >= criteria.minimumObservations && atMs - startMs >= criteria.minimumDurationMs) {
      return { status: 'settled', latencyMs: atMs - write.atMs }
    }
  }
  return { status: 'never-settled' }
}

/**
 * Supply writes and observations on the same millisecond clock (sorted by time internally).
 * The first confirmed target establishes the baseline. Latency ends at the
 * observation that completes the sustained band, measured from the write.
 */
export function analyzeErgTrace(
  unsortedWrites: readonly ErgTargetWrite[],
  unsortedObservations: readonly ErgPowerObservation[],
  criteria: ErgSettlingCriteria,
) {
  const writes = [...unsortedWrites].sort((a, b) => a.atMs - b.atMs)
  const observations = [...unsortedObservations].sort((a, b) => a.atMs - b.atMs)
  const transitions: Transition[] = []
  let confirmedWatts: number | undefined
  for (const [index, write] of writes.entries()) {
    const endMs = writes[index + 1]?.atMs ?? Infinity
    // A repeat write of the same target does not end the settling window.
    const windowEndMs =
      writes.slice(index + 1).find((next) => next.watts !== write.watts)?.atMs ?? Infinity
    const indication = write.indication
    const confirmed =
      indication?.success && indication.atMs >= write.atMs && indication.atMs < endMs

    if (confirmedWatts !== undefined && write.watts !== confirmedWatts) {
      const direction = write.watts > confirmedWatts ? 'rise' : 'fall'
      const outcome: Outcome = confirmed
        ? settle(write, indication.atMs, windowEndMs, observations, criteria)
        : { status: 'unconfirmed' }
      transitions.push({ direction, write, fromWatts: confirmedWatts, ...outcome })
    }
    if (confirmed) confirmedWatts = write.watts
  }
  return { transitions, rise: summarize(transitions, 'rise'), fall: summarize(transitions, 'fall') }
}
