import { layoutRevision } from '../route/ghost'
import type { RideSecond } from '../core/ride-seconds'
import {
  bestLapOf,
  bestLapView,
  compareLaps,
  fastestLap,
  lapOutcome,
  lapTrace,
  roadOf,
  type BestLap,
  type LapTrace,
} from './bestLap'
import { raceCourse, raceCourses } from './raceCourse'
import type { RideChart } from './rideChart'
import type { RideEntry, SavedRide } from './rideHistory'

const ride = { lapTimes: [60, 50, 55], lapMeters: 1000, solo: true, road: 'flat-1000' }

describe('the best lap', () => {
  it('says where on the Ride clock and course the fastest lap began', () => {
    expect(bestLapOf(ride)).toEqual({
      seconds: 50,
      startSeconds: 60,
      startMeters: 1000,
      lapMeters: 1000,
      solo: true,
      road: 'flat-1000',
    })
  })

  it('begins after a Time Trial run-up, which is not one of the laps', () => {
    expect(bestLapOf({ ...ride, runUp: { seconds: 20, meters: 1000 } })).toMatchObject({
      startSeconds: 80,
      startMeters: 2000,
    })
  })

  it('is null without a finished lap', () => {
    expect(bestLapOf({ ...ride, lapTimes: [] })).toBeNull()
  })
})

describe('the road a lap was ridden on', () => {
  it('tells flat courses by length and Routes by their layout, and knows nothing of a lost course', () => {
    expect(roadOf('furnace')).toBe(`flat-${raceCourse('furnace').lapMeters}`)
    const route = raceCourses.find((course) => course.route)!
    expect(roadOf(route.id)).toBe(layoutRevision(route.route!))
    expect(roadOf('gone' as never)).toBeNull()
  })
})

const road = roadOf('furnace')!
const length = raceCourse('furnace').lapMeters

const lapOf = (seconds: number, solo = false): BestLap => ({
  seconds,
  startSeconds: 0,
  startMeters: 0,
  lapMeters: length,
  solo,
  road,
})

const common = (id: number) => ({
  version: 1 as const,
  id,
  finishedAtMs: id,
  minutesRidden: 5,
  rep: 1,
  averageWatts: null,
  fitFile: null,
  trainerDistanceMeters: null,
  trainerActiveSeconds: 300,
})

const race = (id: number, seconds: number, more: object = {}): RideEntry => ({
  ...common(id),
  kind: 'race',
  course: 'furnace',
  laps: 1,
  finished: true,
  place: 1,
  fieldSize: 4,
  seconds,
  bestLap: lapOf(seconds),
  ...more,
})

const route = (id: number, seconds: number, more: object = {}): RideEntry => ({
  ...common(id),
  kind: 'route',
  routeId: 'furnace',
  laps: 1,
  finishSeconds: seconds,
  isBest: false,
  bestLap: lapOf(seconds, true),
  ...more,
})

/** One row a second at a steady pace, filed as a Ride on the furnace course would be. */
const chart = (rideId: number, seconds: number, watts = 200): RideChart => ({
  rideId,
  moments: [],
  rows: Array.from({ length: Math.floor(seconds) + 1 }, (_, t): RideSecond => ({
    t,
    watts,
    cadenceRpm: 90,
    heartRateBpm: null,
    rideSeconds: t,
    courseMeters: (length * t) / seconds,
  })),
})

const saved = (entry: RideEntry, past: RideEntry[], own: RideChart | null): SavedRide => ({
  entry,
  past,
  chart: own,
})

const noChart = () => Promise.resolve(null)

describe('a lap traced from a chart', () => {
  const lap = { ...lapOf(10), startSeconds: 20, startMeters: 1000, lapMeters: 100 }
  const row = (t: number, rideSeconds?: number, courseMeters?: number): RideSecond => ({
    t,
    watts: 200,
    cadenceRpm: 90,
    heartRateBpm: null,
    rideSeconds,
    courseMeters,
  })
  const rows = [
    row(0),
    row(40, 19, 990),
    row(41, 21, 1010),
    // A short dropout repeats the row before it.
    row(42, 21, 1010),
    row(43, 25, 1040),
    row(44, 29, 1090),
    row(45, 31, 1110),
  ]

  it('goes by the Ride clock, not the row number, and ends exactly on the lap', () => {
    const trace = lapTrace({ rideId: 1, moments: [], rows }, lap)!
    expect(trace.points.map(({ t, meters }) => [t, meters])).toEqual([
      [0, 0],
      [1, 10],
      [5, 40],
      [9, 90],
      [10, 100],
    ])
  })

  it('keeps a first lap that began well behind the start line', () => {
    // Seven seconds pass before the line, as from the back of a long grid.
    const rows = [row(0, 1, -30), row(1, 7, -2), row(2, 8, 5), row(3, 14, 90)]
    const trace = lapTrace(
      { rideId: 1, moments: [], rows },
      { ...lap, startSeconds: 0, startMeters: 0, seconds: 15 },
    )
    expect(trace?.points.map(({ t, meters }) => [t, meters])).toEqual([
      [0, 0],
      [1, 0],
      [7, 0],
      [8, 5],
      [14, 90],
      [15, 100],
    ])
  })

  it('is null when the chart stops short of the lap', () => {
    expect(lapTrace({ rideId: 1, moments: [], rows: rows.slice(0, 4) }, lap)).toBeNull()
    expect(lapTrace({ rideId: 1, moments: [], rows: rows.slice(5) }, lap)).toBeNull()
  })
})

describe('two laps compared', () => {
  /** Every 100 m of a 1000 m lap, at 10 m/s except where \`quick\` takes 15 s for 200 to 400 m. */
  const trace = (quick: boolean): LapTrace => ({
    seconds: quick ? 95 : 100,
    lapMeters: 1000,
    points: Array.from({ length: 11 }, (_, i) => {
      const meters = i * 100
      return {
        meters,
        t: i * 10 - (quick ? Math.min(5, Math.max(0, i - 2) * 2.5) : 0),
        watts: quick && (i === 3 || i === 4) ? 300 : 200,
        heartRateBpm: null,
        elevationMeters: Math.min(8, Math.max(0, meters - 200) * 0.04),
      }
    }),
  })

  it('finds the stretch where the time was gained', () => {
    const { gaps, gained, lost } = compareLaps(trace(true), trace(false))
    expect(gaps).toHaveLength(101)
    expect(gaps.at(-1)).toEqual({ meters: 1000, seconds: 5 })
    expect(gained).toEqual({
      fromMeters: 200,
      toMeters: 400,
      seconds: 5,
      watts: [300, 200],
      road: 'climb',
    })
    expect(lost).toBeNull()
  })

  it('counts time behind as negative', () => {
    const { gained, lost } = compareLaps(trace(false), trace(true))
    expect(gained).toBeNull()
    expect(lost).toMatchObject({ fromMeters: 200, seconds: -5, watts: [200, 300] })
  })

  it('never gains and loses time on the same road', () => {
    // Seconds behind at each 100 m. The most won back is over 400 to 600 m, but the loss runs to 500 m.
    const behindBy = [0, 0, 0, -4, 4, 3.5, -1.7, -1.7, -1.7, -1.7, -1.7]
    const steady = trace(false)
    const uneven = {
      ...steady,
      seconds: 98.3,
      points: steady.points.map((p, i) => ({ ...p, t: p.t + behindBy[i]! })),
    }
    const { gained, lost } = compareLaps(uneven, steady)
    expect(lost).toMatchObject({ fromMeters: 300, toMeters: 500 })
    expect(lost!.seconds).toBeCloseTo(-7.5)
    expect(gained).toMatchObject({ fromMeters: 500, toMeters: 700 })
    expect(gained!.seconds).toBeCloseTo(5.2)
    // The other way round, it is the gain that keeps its place.
    const other = compareLaps(steady, uneven)
    expect(other.gained).toMatchObject({ fromMeters: 300, toMeters: 500 })
    expect(other.lost).toMatchObject({ fromMeters: 500, toMeters: 700 })
  })

  it('names no stretch for a difference under 0.2 s', () => {
    const close = { ...trace(false), seconds: 99.9 }
    close.points = close.points.map((p) => (p.meters === 1000 ? { ...p, t: 99.9 } : p))
    expect(compareLaps(close, trace(false))).toMatchObject({ gained: null, lost: null })
  })
})

describe('the best lap on a course', () => {
  it('can come from a Race or a solo Ride', () => {
    expect(fastestLap([route(1, 50), race(2, 40)], 'furnace')).toMatchObject({
      ride: { id: 2 },
      seconds: 40,
      solo: false,
    })
    expect(fastestLap([route(1, 40), race(2, 50)], 'furnace')).toMatchObject({
      ride: { id: 1 },
      solo: true,
    })
    expect(fastestLap([route(1, 50), race(2, 40)], 'furnace', { solo: true })?.seconds).toBe(50)
  })

  it('is never set on the pads, by a quit Ride or on a road that has changed', () => {
    const rides = [
      race(1, 10, { trainerActiveSeconds: null }),
      race(2, 11, { finished: false }),
      route(3, 12, { finishSeconds: null }),
      race(4, 13, { bestLap: { ...lapOf(13), road: 'flat-1' } }),
      race(5, 60),
    ]
    expect(fastestLap(rides, 'furnace')?.ride.id).toBe(5)
  })

  it('can come from a finished Time Trial', () => {
    const trial = route(1, 30, {
      finishSeconds: null,
      summary: { end: { result: { timeTrial: { finished: true } } } },
    })
    expect(fastestLap([race(2, 40), trial], 'furnace')?.ride.id).toBe(1)
  })

  it('stays with the earlier Ride on equal times', () => {
    expect(fastestLap([race(2, 40), race(1, 40)], 'furnace')?.ride.id).toBe(1)
  })

  it("reads an old entry by its laps, if they were as long as today's", () => {
    const old = (lapMeters: number) =>
      race(1, 90, {
        bestLap: undefined,
        laps: 2,
        summary: { race: { lapMeters, lapTimes: [48, 42] } },
      })
    expect(fastestLap([old(length + 0.5)], 'furnace')).toMatchObject({ seconds: 42, lap: null })
    expect(fastestLap([old(length + 2)], 'furnace')).toBeNull()
  })
})

describe('how a lap stands against the best before it', () => {
  it('is a record only for a Ride that counts', () => {
    expect(lapOutcome(race(2, 45), 45, 50)).toBe('record')
    expect(lapOutcome(race(2, 90, { finished: false }), 45, 50)).toBe('uncounted')
    expect(lapOutcome(route(2, 45, { finishSeconds: null }), 45, 50)).toBe('uncounted')
    expect(lapOutcome(race(2, 55), 55, 50)).toBe('slower')
  })

  it('goes by the times as they are shown', () => {
    expect(lapOutcome(race(2, 49.996), 49.996, 50.004)).toBe('level')
    expect(lapOutcome(race(2, 49.99), 49.99, 50)).toBe('record')
  })
})

describe('the best lap after a Ride', () => {
  const first = race(1, 50)
  const second = race(2, 45)
  const load = (id: number) => Promise.resolve(chart(id, id === 1 ? 50 : 45, 180))

  it('compares a new best with the one it beat, however late it is reopened', async () => {
    const view = await bestLapView(saved(second, [first], chart(2, 45, 220)), load)
    expect(view).toMatchObject({
      now: { seconds: 45, averageWatts: 220, averageHeartRate: null },
      best: { ride: { id: 1 }, seconds: 50, averageWatts: 180 },
      bestSolo: null,
    })
    expect(view!.now.averageKmh).toBeCloseTo((length / 45) * 3.6)
    expect(view!.comparison!.gaps.at(-1)!.seconds).toBeCloseTo(5)
    const later = saved(second, [race(3, 40), first], chart(2, 45, 220))
    expect(await bestLapView(later, load)).toEqual(view)
  })

  it('averages the watts and heart rate of the lap’s own seconds, skipping what was not read', async () => {
    // Seconds 11 to 14 are the lap; the rows either side would change every average.
    const lapRows: [watts: number | null, heartRateBpm: number | null][] = [
      [100, 120],
      [200, null],
      [null, 150],
      [330, 159],
    ]
    const rows = chart(2, 20).rows.map((row) => {
      const [watts, heartRateBpm] = lapRows[row.t - 11] ?? [999, 10]
      return { ...row, watts, heartRateBpm }
    })
    const entry = race(2, 4, { bestLap: { ...lapOf(4), startSeconds: 10, lapMeters: length } })
    const own = { ...chart(2, 20), rows: rows.map((r) => ({ ...r, courseMeters: r.t * 10 })) }
    const view = await bestLapView(saved(entry, [], own), noChart)
    expect(view!.now).toMatchObject({ averageWatts: 210, averageHeartRate: 143 })
  })

  it('averages the speed ridden on a fast track, not the speed its road went by', async () => {
    const fast = raceCourse('route-overdrive' as never).lapMeters
    const lap = { ...lapOf(90, true), lapMeters: fast, road: roadOf('route-overdrive' as never)! }
    const entry = route(2, 90, { routeId: 'route-overdrive', bestLap: lap })
    const view = await bestLapView(saved(entry, [], null), noChart)
    expect(view!.now.averageKmh).toBeCloseTo((fast / 2 / 90) * 3.6)
  })

  it('adds the best solo lap when a solo Ride is up against a Race lap', async () => {
    const view = await bestLapView(saved(route(3, 48), [route(1, 50), race(2, 45)], null), noChart)
    expect(view).toMatchObject({ best: { ride: { id: 2 } }, bestSolo: { ride: { id: 1 } } })
  })

  it('has no comparison with a lap whose chart is missing or cannot be loaded', async () => {
    const ride = saved(second, [first], chart(2, 45))
    for (const load of [noChart, () => Promise.reject(new Error('gone'))]) {
      expect(await bestLapView(ride, load)).toMatchObject({
        best: { ride: { id: 1 }, averageWatts: null },
        comparison: null,
      })
    }
  })

  it('falls back on the Ghost for a best solo lap with no chart', async () => {
    const own = (seconds: number): RideChart => ({
      ...chart(2, 45),
      ghostBefore: {
        seconds,
        points: Array.from({ length: 50 }, (_, t) => ({
          t,
          meters: (length * t) / 50,
          watts: 170,
          speedKmh: 30,
        })),
      },
    })
    const view = await bestLapView(saved(route(2, 45), [route(1, 50)], own(50.04)), noChart)
    expect(view!.best!.averageWatts).toBe(170)
    expect(view!.comparison!.gaps.at(-1)!.seconds).toBeCloseTo(5)
    // Another lap's Ghost says nothing about this one.
    const other = await bestLapView(saved(route(2, 45), [route(1, 50)], own(50.1)), noChart)
    expect(other!.comparison).toBeNull()
  })

  it('compares the laps a quit Ride completed', async () => {
    const quit = race(2, 70, {
      finished: false,
      laps: 3,
      bestLap: undefined,
      summary: { race: { lapMeters: length, lapTimes: [48, 45] } },
    })
    const own = chart(2, 93)
    own.rows = own.rows.map((row) => ({
      ...row,
      courseMeters: row.t <= 48 ? (length * row.t) / 48 : length + (length * (row.t - 48)) / 45,
    }))
    const view = await bestLapView(saved(quit, [first], own), load)
    expect(view).toMatchObject({ now: { seconds: 45 }, best: { seconds: 50 } })
    expect(view!.comparison!.gaps.at(-1)!.seconds).toBeCloseTo(5)
    expect(await bestLapView(saved(quit, [first], null), load)).toMatchObject({
      now: { seconds: 45, averageWatts: null },
      comparison: null,
    })
  })

  it('shows nothing when the past Rides could not be read', async () => {
    expect(await bestLapView({ ...saved(second, [], null), past: null }, noChart)).toBeNull()
  })

  it('shows nothing for a pad Ride or a course that has been removed', async () => {
    const pads = race(2, 45, { trainerActiveSeconds: null })
    expect(await bestLapView(saved(pads, [first], null), noChart)).toBeNull()
    const gone = route(2, 45, { routeId: 'gone' })
    expect(
      await bestLapView(saved(gone, [route(1, 50, { routeId: 'gone' })], null), noChart),
    ).toBeNull()
  })
})
