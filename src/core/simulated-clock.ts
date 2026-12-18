import type { TrainerClock } from './trainer-link'

export interface SimulatedClock extends TrainerClock {
  /** Move time forward synchronously, running each due callback at its scheduled time. */
  advanceBy(durationMs: number): void
}

type RepeatingCallback = {
  intervalMs: number
  dueMs: number
  callback: () => void
}

export function createSimulatedClock(): SimulatedClock {
  let nowMs = 0
  let advancing = false
  const callbacks = new Set<RepeatingCallback>()

  return {
    nowMs: () => nowMs,
    every(intervalMs, callback) {
      if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0) {
        throw new RangeError('Interval must be a positive whole number of milliseconds')
      }
      const entry = { intervalMs, callback, dueMs: nowMs + intervalMs }
      callbacks.add(entry)
      return () => callbacks.delete(entry)
    },
    advanceBy(durationMs) {
      const endMs = nowMs + durationMs
      if (!Number.isSafeInteger(durationMs) || durationMs < 0 || !Number.isSafeInteger(endMs)) {
        throw new RangeError('Advance must stay within the supported whole millisecond range')
      }
      if (advancing) throw new Error('Cannot advance the simulated clock from a callback')

      advancing = true
      try {
        for (;;) {
          let next: RepeatingCallback | undefined
          for (const entry of callbacks) {
            if (entry.dueMs <= endMs && (!next || entry.dueMs < next.dueMs)) {
              next = entry
            }
          }
          if (!next) break

          nowMs = next.dueMs
          next.dueMs += next.intervalMs
          next.callback()
        }
        nowMs = endMs
      } finally {
        advancing = false
      }
    },
  }
}
