import type { SimulatedClock } from '../core/simulated-clock'

/** A longer gap than this means the phone slept or the app was suspended, not that the rider rode on. */
const maxGapMs = 1000

/** How much clock time each step of a Ride covers. */
const stepMs = 100

/**
 * Moves a Ride's clock with real time, and calls `onTick` ten times a second. The timer rarely fires exactly on a step,
 * so `at` says when the last step was, in real seconds: Unity spaces the riders' movement by it.
 */
export function driveRideClock(clock: SimulatedClock, rate: number, onTick: (at: number) => void) {
  let lastMs = Math.floor(performance.now())
  const timer = setInterval(() => {
    const nowMs = Math.floor(performance.now())
    clock.advanceBy(Math.min(nowMs - lastMs, maxGapMs) * rate)
    lastMs = nowMs
    onTick((clock.nowMs() - (clock.nowMs() % stepMs)) / rate / 1000)
  }, 100)
  return () => clearInterval(timer)
}
