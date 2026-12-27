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

it.each([1, 4])(
  'stamps each tick at %sx with the real time of its last step, not of a late timer',
  (rate) => {
    jest.useFakeTimers()
    let now = 0
    jest.spyOn(performance, 'now').mockImplementation(() => now)
    const clock = createSimulatedClock()
    let steps = 0
    clock.every(100, () => {
      steps++
    })
    const stop = driveRideClock(clock, rate, (at) =>
      expect(at).toBeCloseTo((steps * 0.1) / rate, 9),
    )
    for (let i = 0; i < 25; i++) {
      now += 110
      jest.advanceTimersByTime(100)
    }
    expect(steps).toBeGreaterThan(20)
    stop()
    jest.restoreAllMocks()
  },
)
