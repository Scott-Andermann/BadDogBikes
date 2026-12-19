import type { SimulatedClock } from '../core/simulated-clock'

/** A longer gap than this means the phone slept or the app was suspended, not that the rider rode on. */
const maxGapMs = 1000

/** Moves a Ride's clock with real time, and calls `onTick` ten times a second. */
export function driveRideClock(clock: SimulatedClock, rate: number, onTick: () => void) {
  let lastMs = Math.floor(performance.now())
  const timer = setInterval(() => {
    const nowMs = Math.floor(performance.now())
    clock.advanceBy(Math.min(nowMs - lastMs, maxGapMs) * rate)
    lastMs = nowMs
    onTick()
  }, 100)
  return () => clearInterval(timer)
}
