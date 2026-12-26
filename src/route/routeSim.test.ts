import { routeElevation } from './slope'
import type { RouteLayout } from '../race/routes'
import { currentLap, routeSlope, startRoute, stepRoute, type RouteState } from './routeSim'

const kmh = (mps: number) => mps * 3.6

/** A road of constant slope, long enough that no test finishes it unless it means to. */
const road = (slope: number, lengthMeters = 20_000): RouteLayout => ({
  id: 'route-test',
  name: 'Test',
  lengthMeters,
  climbMeters: Math.max(0, slope) * lengthMeters,
  stepMeters: 10,
  slopes: Array.from({ length: Math.ceil(lengthMeters / 10) }, () => slope),
  traps: [],
})

type Input = { pedaling: boolean; push: boolean }
const pedal: Input = { pedaling: true, push: false }
const coast: Input = { pedaling: false, push: false }

function ride(
  s: RouteState,
  seconds: number,
  input: Input,
  dt = 0.25,
  watch?: (s: RouteState) => void,
): RouteState {
  for (let t = 0; t < seconds; t += dt) {
    s = stepRoute(s, dt, input)
    watch?.(s)
  }
  return s
}

// 200 W is 75% of this FTP.
const ftp200 = 200 / 0.75

describe('route speed', () => {
  it('settles at a believable speed for the watts and the slope', () => {
    const flat = ride(startRoute(road(0), { ftp: ftp200, riderKg: 75 }), 180, pedal)
    expect(kmh(flat.speed)).toBeGreaterThan(33)
    expect(kmh(flat.speed)).toBeLessThan(37)

    const climb = ride(startRoute(road(0.08), { ftp: ftp200, riderKg: 75 }), 120, pedal)
    expect(kmh(climb.speed)).toBeGreaterThan(9)
    expect(kmh(climb.speed)).toBeLessThan(11)
  })

  it('coasting down a 10% hill tops out well under the 80 km/h limit', () => {
    let top = 0
    const s = ride(
      startRoute(road(-0.1), { ftp: 250, riderKg: 75 }),
      400,
      coast,
      0.25,
      (x) => (top = Math.max(top, x.speed)),
    )
    expect(kmh(s.speed)).toBeGreaterThan(60)
    expect(kmh(s.speed)).toBeLessThan(80)
    expect(kmh(top)).toBeLessThanOrEqual(80)
  })

  it('coasting up a 10% hill stops the Dog, never backwards, and pedaling goes on from the stop', () => {
    const start = { ...startRoute(road(0.1), { ftp: 250, riderKg: 75 }), speed: 40 / 3.6 }
    let lowest = Infinity
    let stopped = ride(start, 60, coast, 0.25, (x) => (lowest = Math.min(lowest, x.speed)))
    expect(lowest).toBe(0)
    expect(stopped.speed).toBe(0)
    expect(Number.isNaN(stopped.meters)).toBe(false)
    const meters = stopped.meters
    expect(ride(stopped, 60, coast).meters).toBe(meters)
    stopped = ride(stopped, 10, pedal)
    expect(stopped.speed).toBeGreaterThan(0)
    expect(stopped.meters).toBeGreaterThan(meters)
  })

  it('resumes pedaling from a stop on a 22% climb', () => {
    const steep = startRoute(road(0.22 / Math.hypot(1, 0.22)), { ftp: 250, riderKg: 75 })
    const s = ride(steep, 30, pedal)
    expect(s.meters).toBeGreaterThan(20)
    expect(kmh(s.speed)).toBeGreaterThan(2.5)
  })

  it('a heavier rider is slower uphill', () => {
    const at = (riderKg: number) =>
      ride(startRoute(road(0.08), { ftp: 250, riderKg }), 90, pedal).meters
    expect(at(120)).toBeLessThan(at(60))
  })

  it('push goes harder than pedal until the legs tire', () => {
    const push: Input = { pedaling: true, push: true }
    const s = startRoute(road(0.04), { ftp: 250, riderKg: 75 })
    const fresh = ride(s, 10, push)
    expect(fresh.power).toBeGreaterThan(ride(s, 10, pedal).power)
    expect(fresh.legs).toBeLessThan(1)
    const spent = ride(s, 60, push)
    expect(spent.legs).toBeLessThan(0.1)
    expect(spent.power).toBeLessThan(fresh.power)
  })

  it('takes the same time to ride whatever the step size', () => {
    const hilly: RouteLayout = {
      ...road(0),
      lengthMeters: 1500,
      slopes: Array.from({ length: 150 }, (_, i) => (i % 40 < 20 ? 0.06 : -0.05)),
    }
    const time = (dt: number) =>
      ride(startRoute(hilly, { ftp: 250, riderKg: 75 }), 600, pedal, dt).seconds
    const base = time(0.1)
    expect(time(0.5)).toBeCloseTo(base, 0)
    expect(Math.abs(time(0.37) - base) / base).toBeLessThan(0.005)
    expect(Math.abs(time(2) - base) / base).toBeLessThan(0.005)
  })
})

describe('laps', () => {
  const loop: RouteLayout = {
    ...road(0, 605),
    loop: true,
    slopes: Array.from({ length: 61 }, (_, i) => (i < 10 ? 0.05 : i < 20 ? -0.05 : 0)),
  }
  const rider = { ftp: 250, riderKg: 75 }

  it('carries speed over the line, rides the same hills again, and finishes after the last lap', () => {
    let s = startRoute(loop, rider, 3)
    let slowest = Infinity
    const laps = new Set<number>()
    while (!s.finished && s.seconds < 900) {
      s = stepRoute(s, 0.1, pedal)
      laps.add(currentLap(s))
      if (Math.abs(s.meters - 605) < 5) slowest = Math.min(slowest, kmh(s.speed))
    }
    expect(s.meters).toBe(3 * 605)
    expect(slowest).toBeGreaterThan(20)
    expect([...laps]).toEqual([1, 2, 3])
    expect(routeSlope(loop, 605 + 50)).toBe(0.05)
    expect(routeSlope(loop, 2 * 605 + 150)).toBe(-0.05)
  })

  it('rides a Route that is not a loop once, and limits a loop to 20 laps or 100 km', () => {
    expect(startRoute(road(0, 800), rider, 5).laps).toBe(1)
    expect(startRoute(loop, rider, 500).laps).toBe(20)
    expect(startRoute({ ...loop, lengthMeters: 18_000 }, rider, 20).laps).toBe(5)
  })
})

describe('finishing', () => {
  it('stops at the length and records the moment the line was crossed, not the end of the step', () => {
    const layout = road(0, 100)
    const near = { ...startRoute(layout, { ftp: 250, riderKg: 75 }), meters: 95, speed: 20 }
    const done = stepRoute(near, 5, coast)
    expect(done.finished).toBe(true)
    expect(done.meters).toBe(100)
    expect(done.seconds).toBeGreaterThan(0.24)
    expect(done.seconds).toBeLessThan(0.26)
    expect(stepRoute(done, 5, pedal)).toEqual(done)
  })

  it('looks up the slope under the Dog, holding the last one past the end', () => {
    const layout: RouteLayout = { ...road(0, 30), slopes: [0.01, 0.02, -0.03] }
    expect(routeSlope(layout, 0)).toBe(0.01)
    expect(routeSlope(layout, 19.9)).toBe(0.02)
    expect(routeSlope(layout, 25)).toBe(-0.03)
    expect(routeSlope(layout, 30)).toBe(-0.03)
  })
})

it('gives the height above the start between steps, round a loop again and held past the end of a road', () => {
  const road = {
    id: 'r',
    name: 'r',
    lengthMeters: 300,
    climbMeters: 10,
    stepMeters: 100,
    slopes: [0.1, 0, -0.04],
    traps: [],
  }
  expect([0, 50, 150, 250, 400].map((meters) => routeElevation(road, meters))).toEqual([
    0, 5, 10, 8, 6,
  ])
  expect(routeElevation({ ...road, loop: true }, 350)).toBeCloseTo(5)
})
