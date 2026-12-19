import { createSimulatedClock } from '../core/simulated-clock'
import { driveRideClock } from './rideClock'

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

it('does not count time the app was asleep as ridden', () => {
  jest.useFakeTimers()
  const clock = createSimulatedClock()
  const stop = driveRideClock(clock, 1, () => undefined)
  jest.advanceTimersByTime(500)
  const asleep = performance.now() + 600_000
  jest.spyOn(performance, 'now').mockReturnValue(asleep)
  jest.advanceTimersByTime(100)
  expect(clock.nowMs()).toBeLessThanOrEqual(1500)
  stop()
  jest.restoreAllMocks()
})
