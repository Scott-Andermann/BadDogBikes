import { createSimulatedClock } from '../core/simulated-clock'
import { driveRideClock } from './ride-clock'

afterEach(() => jest.useRealTimers())

it.each([1, 30])('advances the simulated clock at %sx and stops after cleanup', (rate) => {
  jest.useFakeTimers()
  const clock = createSimulatedClock()
  const stop = driveRideClock(clock, rate, () => undefined)

  jest.advanceTimersByTime(2000)
  expect(clock.nowMs()).toBe(2000 * rate)

  stop()
  jest.advanceTimersByTime(1000)
  expect(clock.nowMs()).toBe(2000 * rate)
})
