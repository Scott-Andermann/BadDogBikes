import { nextMilestones, powerBests, totals, weeklyLoad } from './progress'
import type { RideEntry } from './rideHistory'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

/** Local time, as the rider reads it. Months count from 1. */
const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute)

const ride = (finished: Date, more: Partial<RideEntry> = {}) =>
  ({
    kind: 'ramp',
    id: finished.getTime(),
    finishedAtMs: finished.getTime(),
    trainerActiveSeconds: 600,
    virtualDistanceMeters: 5_000,
    ...more,
  }) as RideEntry

const loaded = (finished: Date, load: number | null) =>
  ride(finished, { numbers: { load } as RideEntry['numbers'] })
const onPads = (finished: Date) =>
  ride(finished, {
    trainerActiveSeconds: null,
    numbers: { load: 50 } as RideEntry['numbers'],
    peaks: { 5: 2000 },
  })

describe('weeklyLoad', () => {
  const now = at(2026, 6, 17) // a Wednesday

  it('splits weeks at Monday midnight and keeps empty weeks at 0', () => {
    const weeks = weeklyLoad(
      [
        loaded(at(2026, 6, 14, 23, 30), 40),
        loaded(at(2026, 6, 15, 0, 30), 60),
        loaded(at(2026, 6, 16), 5),
      ],
      now,
      3,
    )
    expect(weeks).toEqual([
      { monday: '2026-06-01', load: 0 },
      { monday: '2026-06-08', load: 40 },
      { monday: '2026-06-15', load: 65 },
    ])
  })

  it('gives eight weeks, ignoring older Rides, pad Rides and Rides without a Load', () => {
    const weeks = weeklyLoad(
      [
        loaded(at(2026, 4, 26), 99),
        loaded(at(2026, 4, 27), 7),
        onPads(at(2026, 6, 16)),
        ride(at(2026, 6, 16)),
        loaded(at(2026, 6, 16), null),
      ],
      now,
    )
    expect(weeks.map((week) => week.load)).toEqual([7, 0, 0, 0, 0, 0, 0, 0])
    expect(weeks[0]!.monday).toBe('2026-04-27')
  })

  // The clocks change on 8 March (US) and 29 March (Europe): that week is not 7 x 24 h long.
  it.each([
    [at(2026, 3, 8, 23, 30), at(2026, 3, 9, 0, 30), at(2026, 3, 18)],
    [at(2026, 3, 29, 23, 30), at(2026, 3, 30, 0, 30), at(2026, 4, 8)],
  ])('keeps late Sunday in its own week across a clock change (case %#)', (sunday, monday, now) => {
    const weeks = weeklyLoad([loaded(sunday, 10), loaded(monday, 20)], now, 3)
    expect(weeks.map((week) => week.load)).toEqual([10, 20, 0])
  })
})

it('totals this month and this year from trainer Rides only', () => {
  const rides = [
    ride(at(2026, 6, 1, 0, 30)),
    ride(at(2026, 5, 31, 23, 30), { trainerActiveSeconds: 100, virtualDistanceMeters: null }),
    ride(at(2026, 1, 1, 0, 30), { trainerActiveSeconds: 50, virtualDistanceMeters: undefined }),
    ride(at(2025, 12, 31, 23, 30)),
    ride(at(2025, 6, 10)),
    onPads(at(2026, 6, 2)),
  ]
  expect(totals(rides, at(2026, 6, 17))).toEqual({
    month: { seconds: 600, meters: 5_000, rides: 1 },
    year: { seconds: 750, meters: 5_000, rides: 3 },
  })
})

it('names the Ride behind each best power, over 90 days and all time', () => {
  const now = at(2026, 6, 17)
  const daysBefore = (days: number) => new Date(now.getTime() - days * 86_400_000)
  const old = ride(daysBefore(91), { peaks: { 5: 900, 60: 400 } })
  const edge = ride(daysBefore(90), { peaks: { 5: 700 } })
  const first = ride(daysBefore(20), { peaks: { 5: 600, 60: 450 } })
  const equal = ride(daysBefore(10), { peaks: { 60: 450 } })
  const bests = powerBests(
    [equal, first, onPads(daysBefore(1)), edge, old, ride(daysBefore(2))],
    now,
  )

  expect(bests.map((best) => best.seconds)).toEqual([5, 15, 60, 300, 600, 1200])
  expect(bests[0]).toEqual({
    seconds: 5,
    days90: { watts: 700, ride: edge },
    allTime: { watts: 900, ride: old },
  })
  expect(bests[2]).toEqual({
    seconds: 60,
    days90: { watts: 450, ride: first },
    allTime: { watts: 450, ride: first },
  })
  expect(bests[1]).toEqual({ seconds: 15, days90: null, allTime: null })
})

describe('nextMilestones', () => {
  const targets = (rides: RideEntry[]) =>
    nextMilestones(rides).map(({ value, target }) => [value, target])
  const km = (distance: number) => ride(at(2026, 6, 1), { virtualDistanceMeters: distance * 1000 })
  const count = (n: number) =>
    Array.from({ length: n }, () => ride(at(2026, 6, 1), { virtualDistanceMeters: null }))

  it('aims at the next distance mark, past the one just reached', () => {
    expect(targets([km(412)])[0]).toEqual([412_000, 500_000])
    expect(targets([km(600), km(400)])[0]).toEqual([1_000_000, 2_000_000])
    expect(targets([km(2500)])[0]).toEqual([2_500_000, 3_000_000])
  })

  it('aims at the next Ride count, counting trainer Rides only', () => {
    expect(targets([...count(37), onPads(at(2026, 6, 1))])[1]).toEqual([37, 50])
    expect(targets(count(10))[1]).toEqual([10, 25])
    expect(targets(count(100))[1]).toEqual([100, 150])
    expect(targets(count(160))[1]).toEqual([160, 200])
  })
})
