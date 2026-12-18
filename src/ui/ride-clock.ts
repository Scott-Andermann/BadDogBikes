import type { SimulatedClock } from '../core/simulated-clock'

export function driveRideClock(clock: SimulatedClock, rate: number, onTick: () => void) {
  let lastMs = Math.floor(performance.now())
  const timer = setInterval(() => {
    const nowMs = Math.floor(performance.now())
    clock.advanceBy((nowMs - lastMs) * rate)
    lastMs = nowMs
    onTick()
  }, 100)
  return () => clearInterval(timer)
}
