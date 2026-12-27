import type { RideSecond } from '../core/ride-seconds'
import { climbsOf } from './climbs'
import { roadOf } from './bestLap'
import { raceCourses } from './raceCourse'
import type { ChartMoment, RideChart } from './rideChart'
import {
  bestCurve,
  challengeRows,
  climbRows,
  curveBest,
  finishGap,
  lapRows,
  riderAttacks,
} from './rideDetailData'
import type { RideEntry } from './rideHistory'

const row = (t: number, more: Partial<RideSecond> = {}): RideSecond => ({
  t,
  watts: 200,
  cadenceRpm: 90,
  heartRateBpm: null,
  ...more,
})
const chartOf = (rows: RideSecond[], moments: ChartMoment[] = []): RideChart => ({
  rideId: 1,
  rows,
  moments,
})
const seconds = (count: number, make: (t: number) => Partial<RideSecond>) =>
  Array.from({ length: count }, (_, t) => row(t, make(t)))

describe('challengeRows', () => {
  // Warm-up to t = 4, a Challenge to 10, Recovery to 14, a Challenge to 22, cool-down.
  const inFirst = (t: number) => t > 4 && t <= 10
  const inSecond = (t: number) => t > 14 && t <= 22
  const rows = seconds(26, (t) => ({
    watts: inFirst(t) ? 240 : inSecond(t) ? 300 : 100,
    targetWatts: inFirst(t) ? 230 : inSecond(t) ? 280 : 90,
    ...(inSecond(t) && { heartRateBpm: 160 }),
  }))
  const moments: ChartMoment[] = [
    { kind: 'challenge', t: 4 },
    { kind: 'shortcut', t: 7 },
    { kind: 'recovery', t: 10 },
    { kind: 'challenge', t: 14 },
    { kind: 'recovery', t: 22 },
  ]
  const first = {
    label: '1',
    planWatts: 230,
    seconds: 6,
    averageWatts: 240,
    averageHeartRate: null,
    place: null,
  }
  const second = {
    label: '2',
    planWatts: 280,
    seconds: 8,
    averageWatts: 300,
    averageHeartRate: 160,
    place: null,
  }

  it("gives each Challenge its own rows, and no other phase's", () => {
    expect(challengeRows(chartOf(rows, moments))).toEqual([first, second])
  })

  it('is not shifted by a pause inside a Challenge', () => {
    // A pause takes no time on `t`: it only marks the row after it.
    const paused = rows.map((r) => (r.t === 8 ? { ...r, broken: true as const } : r))
    expect(challengeRows(chartOf(paused, moments))).toEqual([first, second])
  })

  it('runs a Challenge that was Forfeited to the end of the data', () => {
    expect(challengeRows(chartOf(rows.slice(0, 20), moments.slice(0, 4)))).toEqual([
      first,
      { ...second, seconds: 5 },
    ])
  })
})

describe('lapRows', () => {
  // Two laps of 10 s and 8 s. The rider goes from 3rd to 1st late in the first one.
  const lap = (clock: number, start = 0): Partial<RideSecond> => ({
    rideSeconds: clock,
    watts: clock <= start ? 50 : clock <= start + 10 ? 200 : 260,
    place: clock < start + 9 ? 3 : 1,
  })

  it('gives each lap its own watts and the place at its end, leaving the warm-up out', () => {
    const rows = [
      ...seconds(5, () => ({ watts: 90 })),
      ...Array.from({ length: 18 }, (_, i) => row(5 + i, lap(i + 1))),
    ]
    expect(lapRows(chartOf(rows), [10, 8])).toMatchObject([
      { label: '1', seconds: 10, averageWatts: 200, place: 1 },
      { label: '2', seconds: 8, averageWatts: 260, place: 1 },
    ])
    expect(lapRows(chartOf(rows.slice(0, 13)), [10])[0]!.place).toBe(3)
  })

  it('starts the first lap after a run-up', () => {
    const rows = Array.from({ length: 24 }, (_, i) => row(i, lap(i + 1, 6)))
    expect(lapRows(chartOf(rows), [10, 8], 6).map((r) => r.averageWatts)).toEqual([200, 260])
  })

  it('keeps the times when nothing was recorded', () => {
    expect(lapRows(chartOf([]), [10.5])).toEqual([
      {
        label: '1',
        planWatts: null,
        seconds: 10.5,
        averageWatts: null,
        averageHeartRate: null,
        place: null,
      },
    ])
  })
})

describe('riderAttacks', () => {
  /** A Race of 200 s at 200 W, with an effort of `watts` from each start. */
  const race = (efforts: { from: number; seconds: number; watts?: number }[]) =>
    chartOf(
      seconds(200, (t) => ({
        rideSeconds: t + 1,
        watts:
          efforts.find((e) => t >= e.from && t < e.from + e.seconds)?.watts ??
          (efforts.some((e) => t >= e.from && t < e.from + e.seconds) ? 350 : 200),
      })),
    )

  it('finds one of 12 s at 140% of FTP, once', () => {
    expect(riderAttacks(race([{ from: 50, seconds: 12 }]), 250)).toEqual([{ t: 50 }])
  })

  it('ignores one of 8 s, one at 120%, and the final sprint', () => {
    expect(
      riderAttacks(
        race([
          { from: 50, seconds: 8 },
          { from: 90, seconds: 20, watts: 300 },
          { from: 175, seconds: 25 },
        ]),
        250,
      ),
    ).toEqual([])
  })

  it('does not join two short efforts across a pause, or count the warm-up', () => {
    const chart = race([
      { from: 50, seconds: 12 },
      { from: 100, seconds: 12 },
    ])
    chart.rows[56]!.broken = true
    for (const r of chart.rows.slice(90, 130)) delete r.rideSeconds
    expect(riderAttacks(chart, 250)).toEqual([])
  })
})

describe('finishGap', () => {
  const finish = (place: number, you: number | null, first: number | null = 60) =>
    ({
      kind: 'race',
      finished: true,
      place,
      summary: {
        race: {
          standings: [
            { name: 'Rocket', seconds: first },
            { name: 'You', you: true, seconds: you },
          ],
        },
      },
    }) as unknown as Extract<RideEntry, { kind: 'race' }>

  it('is the gap in the result, and none for the winner', () => {
    expect(finishGap(finish(2, 65.5))).toBe(5.5)
    expect(finishGap(finish(1, 60))).toBe(0)
  })

  it('is unknown without both times', () => {
    expect(finishGap(finish(2, null))).toBeNull()
    expect(finishGap({ ...finish(2, 65.5), summary: undefined })).toBeNull()
  })
})

const course = raceCourses.find((c) => c.route && climbsOf(c.route).length > 0)!
const [climb] = climbsOf(course.route!)
const road = roadOf(course.id)!
const day = 24 * 60 * 60 * 1000
const rideOn = (
  finishedAtMs: number,
  climbSeconds: number,
  more: Partial<RideEntry> & { road?: string } = {},
): RideEntry => {
  const { road: on = road, ...rest } = more
  return {
    version: 1,
    id: finishedAtMs,
    finishedAtMs,
    minutesRidden: 10,
    trainerDistanceMeters: null,
    trainerActiveSeconds: 600,
    rep: 0,
    averageWatts: 200,
    fitFile: null,
    kind: 'route',
    routeId: course.id,
    laps: 1,
    finishSeconds: 600,
    isBest: false,
    bestLap: {
      seconds: 600,
      startSeconds: 0,
      startMeters: 0,
      lapMeters: course.lapMeters,
      solo: true,
      road: on,
    },
    climbs: [
      {
        startMeters: climb!.startMeters,
        endMeters: climb!.endMeters,
        seconds: climbSeconds,
        averageWatts: 250,
      },
    ],
    ...rest,
  } as RideEntry
}

it('compares a climb only with earlier Rides on the same road', () => {
  const past = [
    rideOn(10 * day, 100),
    rideOn(11 * day, 95),
    rideOn(12 * day, 50, { road: 'before the road changed' }),
    rideOn(13 * day, 40, { routeId: 'another' } as Partial<RideEntry>),
    rideOn(30 * day, 30),
  ]
  expect(climbRows(rideOn(20 * day, 90), past)).toMatchObject([
    { seconds: 90, slope: climb!.slope, best: 95 },
  ])
  expect(climbRows(rideOn(20 * day, 90), [past[2]!])).toMatchObject([{ seconds: 90, best: null }])
})

it('takes the best power at each duration from the 90 days before a Ride', () => {
  const past = [
    rideOn(5 * day, 0, { peaks: { 5: 900 } }),
    rideOn(20 * day, 0, { peaks: { 5: 600, 60: 300 } }),
    rideOn(50 * day, 0, { peaks: { 5: 500, 60: 320 } }),
    rideOn(100 * day, 0, { peaks: { 5: 1000 } }),
    rideOn(101 * day, 0, { peaks: { 5: 1000 } }),
  ]
  expect(bestCurve(past, 100 * day)).toEqual({ 5: 600, 60: 320 })
})

describe('the new best marked on the power curve', () => {
  const at = 100 * day
  const mine = rideOn(at, 0, { peaks: { 5: 610, 60: 400, 300: 250 } })
  const before = (days: number, more: Partial<RideEntry> = {}) =>
    rideOn(at - days * day, 0, { peaks: { 5: 600, 60: 300 }, ...more })
  const three = [before(1), before(2), before(3)]

  it('is the biggest gain, once three Rides came before', () => {
    expect(curveBest(mine, three)).toBe(60)
    expect(curveBest(mine, [before(1)])).toBeNull()
    expect(curveBest(mine, [])).toBeNull()
  })

  it('counts no Ride on the pads, and none finished later, towards the three', () => {
    expect(
      curveBest(mine, [...three.slice(1), before(4, { trainerActiveSeconds: null })]),
    ).toBeNull()
    expect(curveBest(mine, [...three.slice(1), before(-1)])).toBeNull()
  })

  it('waits while a Ride from the last 90 days is unread, but not for an older one', () => {
    const unread = { peaks: undefined, fitFile: 'badDogBikes-2026-01-01-000000.fit' }
    expect(curveBest(mine, [...three, before(30, unread)])).toBeNull()
    expect(curveBest(mine, [...three, before(95, unread)])).toBe(60)
  })

  it('is absent when nothing was beaten', () => {
    expect(curveBest(rideOn(at, 0, { peaks: { 5: 600 } }), three)).toBeNull()
  })
})
