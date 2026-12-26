import type { RideSecond } from '../core/ride-seconds'
import type { RouteLayout } from '../race/routes'
import { climbsOf, climbTimes } from './climbs'

/** A road made of [meters, slope] pieces, in 10 m steps. */
function road(...pieces: [number, number][]): RouteLayout {
  const slopes = pieces.flatMap(([meters, slope]) => Array<number>(meters / 10).fill(slope))
  return {
    id: 'route-made-up',
    name: 'Made up',
    loop: true,
    lengthMeters: slopes.length * 10,
    climbMeters: 0,
    stepMeters: 10,
    slopes,
    traps: [],
  }
}

const row = (rideSeconds: number, courseMeters: number, watts: number | null): RideSecond => ({
  t: rideSeconds,
  rideSeconds,
  courseMeters,
  watts,
  cadenceRpm: null,
  heartRateBpm: null,
})

describe('the climbs of a road', () => {
  it('joins two rises across a short dip', () => {
    const [climb, ...rest] = climbsOf(road([400, 0.05], [50, -0.02], [200, 0.05]))
    expect(rest).toEqual([])
    expect(climb).toMatchObject({ startMeters: 0, endMeters: 650 })
    expect(climb!.slope).toBeCloseTo(29 / 650)
  })

  it('leaves out a rise shorter than 300 m', () => {
    expect(climbsOf(road([250, 0.08]))).toEqual([])
  })

  it('leaves the flat road on either side out of the climb', () => {
    expect(climbsOf(road([500, 0], [400, 0.05], [500, -0.01]))).toMatchObject([
      { startMeters: 500, endMeters: 900 },
    ])
  })

  it('splits at a dip longer than 100 m and keeps road order', () => {
    expect(climbsOf(road([300, 0.05], [110, 0], [400, 0.05]))).toMatchObject([
      { startMeters: 0, endMeters: 300 },
      { startMeters: 410, endMeters: 810 },
    ])
  })

  it('ends at the line when the last step overshoots it', () => {
    const layout = { ...road([400, 0.05]), lengthMeters: 398 }
    expect(climbsOf(layout)).toMatchObject([{ startMeters: 0, endMeters: 398 }])
  })
})

describe('the climb times of a Ride', () => {
  // The climb runs from 100 m to 500 m of a 1000 m lap.
  const layout = road([100, 0], [400, 0.05], [500, 0])

  it('keeps the fastest lap, timed between the rows either side of each end', () => {
    const rows = [
      row(0, 0, 100),
      row(20, 200, 200),
      row(60, 600, null),
      row(100, 1000, 100),
      row(110, 1200, 300),
      row(120, 1400, 320),
      row(130, 1600, 100),
    ]
    expect(climbTimes(layout, rows)).toEqual([
      { startMeters: 100, endMeters: 500, seconds: 20, averageWatts: 310 },
    ])
  })

  it('times a climb at the start from the clock starting, before the first row', () => {
    const rows = [row(1, 4, 200), row(61, 604, 200)]
    expect(climbTimes(road([400, 0.05], [600, 0]), rows)).toMatchObject([{ seconds: 40.6 }])
    // A Time Trial joins the road near the end of a lap, long after the start of it.
    expect(climbTimes(road([400, 0.05], [600, 0]), [row(1, 804, 200), row(9, 900, 200)])).toEqual(
      [],
    )
  })

  it('times a climb ending at the line from the finish, when the rows stop short of it', () => {
    const toTheLine = { ...road([500, 0], [400, 0.05]), loop: false }
    const rows = [row(0, 0, 100), row(50, 500, 200), row(88, 880, 300)]
    expect(climbTimes(toTheLine, rows, { rideSeconds: 90, courseMeters: 900 })).toEqual([
      { startMeters: 500, endMeters: 900, seconds: 40, averageWatts: 250 },
    ])
    expect(climbTimes(toTheLine, rows)).toEqual([])
  })

  it('leaves out a climb the rows do not cover from bottom to top', () => {
    expect(climbTimes(layout, [row(0, 150, 200), row(40, 550, 200), row(90, 1400, 200)])).toEqual(
      [],
    )
  })
})
