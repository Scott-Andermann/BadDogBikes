import type { RouteLayout } from '../race/routes'
import type { GhostLap } from './ghost'
import { createLapChase } from './lapChase'
import { startRoute, type RouteState } from './routeSim'

/** Sizzle's length, which floating point doesn't divide evenly. */
const length = 1475.8397729700955
const loop: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: length,
  climbMeters: 0,
  stepMeters: 10,
  slopes: [0],
  traps: [],
}

const trial = startRoute(loop, { ftp: 250, riderKg: 75 }, 3, { runUp: 200 })
const at = (seconds: number, meters: number): RouteState => ({
  ...trial,
  seconds,
  meters,
  speed: 10,
})

/** A lap ridden at a steady pace. */
const steady = (seconds: number): GhostLap => ({
  seconds,
  samples: [
    { t: 0, meters: 0, power: 200, speed: 10 },
    { t: seconds, meters: length, power: 200, speed: 10 },
  ],
})

function chase(best: GhostLap | null, timeTrial = true) {
  const store = {
    lap: best,
    attempts: 0,
    best: () => store.lap,
    offer: (lap: GhostLap) => {
      if (!store.lap || lap.seconds < store.lap.seconds) store.lap = lap
    },
    countAttempt: () => {
      store.attempts++
    },
  }
  const made = createLapChase(store, timeTrial)
  let previous = at(0, length - 200)
  const ride = (seconds: number, meters: number) => {
    const next = at(seconds, meters)
    made.step(previous, next)
    previous = next
    return made.view(next)
  }
  return { store, ride }
}

it('starts the ghost at the line, on the lap clock', () => {
  const { ride } = chase(steady(length / 10))
  expect(ride(10, length - 100)).toBeNull()
  // The line is crossed at 20 s; 5 s later a 10 m/s ghost is 50 m past it.
  ride(20, length)
  const view = ride(25, length + 40)!
  expect(view.meters).toBeCloseTo(length + 50)
  expect(view.gap).toBeCloseTo(1)
})

it('counts the attempt once, when the run-up reaches the line', () => {
  const { ride, store } = chase(null)
  ride(10, length - 100)
  expect(store.attempts).toBe(0)
  ride(20, length + 1)
  ride(200, 2 * length + 1)
  expect(store.attempts).toBe(1)
})

it('runs a first attempt solo, then chases that lap from the next line', () => {
  const { ride, store } = chase(null)
  expect(ride(20, length)).toBeNull()
  expect(ride(120, 1.5 * length)).toBeNull()
  const view = ride(220, 2 * length)!
  expect(store.lap!.seconds).toBeCloseTo(200)
  expect(view.meters).toBeCloseTo(2 * length)
})

it('swaps in a faster lap at the line and keeps the ghost through a slower one', () => {
  const { ride, store } = chase(steady(150))
  ride(20, length)
  ride(120, 2 * length)
  expect(store.lap!.seconds).toBeCloseTo(100)
  expect(ride(170, 2.5 * length)!.meters).toBeCloseTo(2.5 * length)
  ride(320, 3 * length)
  expect(store.lap!.seconds).toBeCloseTo(100)
})

it('takes the ghost off the road when it finishes before the rider, and keeps the gap', () => {
  const { ride } = chase(steady(100))
  ride(20, length)
  const view = ride(130, length + length / 2)!
  expect(view.meters).toBeNull()
  expect(view.gap).toBeCloseTo(60)
})

it('records the last lap, ending exactly on the finish', () => {
  const { ride, store } = chase(null)
  ride(20, length)
  ride(220, 2 * length)
  ride(320, 3 * length)
  ride(370, trial.laps * length)
  expect(store.lap!.seconds).toBeCloseTo(50)
})

it('saves laps on an ordinary Route Ride without counting attempts or showing a ghost', () => {
  const { ride, store } = chase(null, false)
  ride(20, length)
  expect(ride(120, 2 * length)).toBeNull()
  expect(store.lap).not.toBeNull()
  expect(store.attempts).toBe(0)
})
