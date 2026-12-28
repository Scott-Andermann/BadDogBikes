import AsyncStorage from '@react-native-async-storage/async-storage'
import { parseEntry, parseProfile } from './backupSchema'
import * as milestones from './milestones'
import { describeMilestone, milestonesOf, type Milestone, type MilestoneKind } from './milestones'
import { applyRide, setChainGoal, newProfile, type Profile, type RideResult } from './profile'
import { raceCourse, raceCourses } from './raceCourse'
import { roadOf } from './bestLap'
import { keepRide, loadRides, trainingEntry, type RideEntry } from './rideHistory'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const day = 86_400_000
const now = Date.UTC(2026, 11, 25, 12)
const daysAgo = (days: number) => now - days * day

function ride(at: number, extra: object = {}): RideEntry {
  return {
    version: 1,
    id: at,
    finishedAtMs: at,
    minutesRidden: 30,
    rep: 1,
    averageWatts: null,
    fitFile: null,
    trainerActiveSeconds: 1800,
    trainerDistanceMeters: null,
    kind: 'training',
    rideType: 'Threshold',
    depth: 1,
    passes: 0,
    challenges: 0,
    bossWon: false,
    forfeited: false,
    ...extra,
  } as RideEntry
}
const race = (at: number, seconds: number, extra: object = {}) =>
  ride(at, {
    kind: 'race',
    course: 'furnace',
    laps: 1,
    finished: true,
    place: 2,
    fieldSize: 4,
    seconds,
    bestLap: {
      seconds,
      startSeconds: 0,
      startMeters: 0,
      lapMeters: raceCourse('furnace').lapMeters,
      solo: false,
      road: `flat-${raceCourse('furnace').lapMeters}`,
    },
    ...extra,
  })
const route = (at: number, finishSeconds: number, laps = 1) =>
  ride(at, { kind: 'route', routeId: 'gone', laps, finishSeconds, isBest: false })
/** Three past Rides, enough for power and longest Ride to count. */
const three = (peaks: object = { 600: 200 }) =>
  [1, 2, 3].map((n) => ride(daysAgo(n + 5), { peaks }))
const kinds = (found: Milestone[]) =>
  found.map((m) => (m.seconds ? `${m.kind} ${m.seconds}` : m.kind))

describe('power milestones', () => {
  it('waits for three past trainer Rides with power', () => {
    const past: RideEntry[] = []
    const earned = [1, 2, 3, 4].map((n) => {
      const next = ride(daysAgo(10 - n), { peaks: { 5: 100 + n } })
      const found = milestonesOf(next, past)
      past.push(next)
      return kinds(found)
    })
    expect(earned).toEqual([[], [], [], ['powerAllTime 5']])
    // Rides that had nothing to show don't count towards the three.
    expect(
      milestonesOf(ride(now, { peaks: { 5: 900 } }), [
        ...three({}),
        ride(daysAgo(1), { peaks: { 5: 100 } }),
      ]),
    ).toEqual([])
  })

  const older = [
    ride(daysAgo(200), { peaks: { 600: 262 } }),
    ride(daysAgo(34), { peaks: { 600: 249 } }),
    ride(daysAgo(20), { peaks: { 600: 230 } }),
  ]

  it('names the 90-day best it beat when the all-time best stands', () => {
    expect(milestonesOf(ride(now, { peaks: { 600: 256 } }), older)).toEqual([
      { kind: 'power90Days', seconds: 600, value: 256, previous: 249, previousAtMs: daysAgo(34) },
    ])
  })

  it('counts a Ride exactly 90 days old, and none older', () => {
    const at = (days: number) => [
      ...three({ 600: 100 }),
      ride(daysAgo(days), { peaks: { 600: 300 } }),
    ]
    expect(milestonesOf(ride(now, { peaks: { 600: 256 } }), at(90))).toEqual([])
    expect(kinds(milestonesOf(ride(now, { peaks: { 600: 256 } }), at(90.01)))).toEqual([
      'power90Days 600',
    ])
  })

  it('claims no all-time best while an older Ride still awaits its power', () => {
    const waiting = (days: number) => [
      ...three(),
      ride(daysAgo(days), { fitFile: 'badDogBikes-2026-01-01-000000.fit' }),
    ]
    const next = ride(now, { peaks: { 600: 256 } })
    expect(kinds(milestonesOf(next, waiting(200)))).toEqual(['power90Days 600'])
    expect(milestonesOf(next, waiting(30))).toEqual([])
  })

  it('leads each group with its biggest gain and puts the others last', () => {
    const past = [
      ride(daysAgo(200), { peaks: { 600: 300, 1200: 280 } }),
      ...three({ 5: 500, 15: 400, 60: 300, 600: 200, 1200: 200 }),
    ]
    const next = ride(now, {
      peaks: { 5: 510, 15: 480, 60: 330, 600: 220, 1200: 260 },
      bossWon: true,
    })
    expect(kinds(milestonesOf(next, past))).toEqual([
      'powerAllTime 15',
      'bossDepth',
      'power90Days 1200',
      'powerAllTime 60',
      'powerAllTime 5',
      'power90Days 600',
    ])
  })
})

describe('course milestones', () => {
  it('earns no best for a first time on a course', () => {
    expect(milestonesOf(race(now, 60), [])).toEqual([])
    expect(milestonesOf(route(now, 600), [route(daysAgo(1), 700, 2)])).toEqual([])
  })

  it('beats a lap and a Route time set on the trainer, never on the pads', () => {
    const pads = { trainerActiveSeconds: null }
    expect(milestonesOf(race(now, 60), [race(daysAgo(2), 62), race(daysAgo(1), 40, pads)])).toEqual(
      [
        {
          kind: 'bestLap',
          value: 60,
          name: raceCourse('furnace').name,
          previous: 62,
          previousAtMs: daysAgo(2),
        },
      ],
    )
    expect(
      milestonesOf(route(now, 600), [
        route(daysAgo(2), 620),
        { ...route(daysAgo(1), 500), ...pads },
      ]),
    ).toEqual([
      { kind: 'routeBest', value: 600, name: 'gone', previous: 620, previousAtMs: daysAgo(2) },
    ])
    expect(milestonesOf(race(now, 63), [race(daysAgo(2), 62)])).toEqual([])
  })

  it('names one best, not two, when one lap of a Route is both', () => {
    const lapped = (at: number, seconds: number, laps: number) => {
      const { id, lapMeters } = raceCourses.find((course) => course.route)!
      const road = roadOf(id)!
      return {
        ...route(at, seconds, laps),
        routeId: id,
        bestLap: {
          seconds: seconds / laps,
          startSeconds: 0,
          startMeters: 0,
          lapMeters,
          solo: true,
          road,
        },
      } as RideEntry
    }
    expect(kinds(milestonesOf(lapped(now, 600, 1), [lapped(daysAgo(1), 620, 1)]))).toEqual([
      'bestLap',
    ])
    expect(kinds(milestonesOf(lapped(now, 1200, 2), [lapped(daysAgo(1), 1240, 2)]))).toEqual([
      'bestLap',
      'routeBest',
    ])
  })

  it('awards the first Race win on a course only', () => {
    const won = race(now, 60, { place: 1, bestLap: undefined, laps: 2 })
    expect(kinds(milestonesOf(won, [race(daysAgo(1), 50)]))).toEqual(['courseWin'])
    expect(milestonesOf(won, [race(daysAgo(1), 50, { place: 1, laps: 2 })])).toEqual([])
  })

  it('awards the first Boss win at a Depth in a Region', () => {
    const win = (at: number, extra: object = {}) => ride(at, { bossWon: true, depth: 4, ...extra })
    const others = [
      win(daysAgo(1), { depth: 5 }),
      win(daysAgo(2), { rideType: 'Endurance' }),
      win(daysAgo(3), { forfeited: true }),
    ]
    expect(milestonesOf(win(now), others)).toEqual([
      { kind: 'bossDepth', value: 4, name: 'Big Ember' },
    ])
    expect(milestonesOf(win(now), [win(daysAgo(9))])).toEqual([])
  })
})

describe('total milestones', () => {
  it('shows only the higher distance mark a Ride passes, and nothing on the pads', () => {
    const past = [ride(daysAgo(1), { virtualDistanceMeters: 240_000 })]
    expect(milestonesOf(ride(now, { virtualDistanceMeters: 270_000 }), past)).toEqual([
      { kind: 'distance', value: 500_000 },
    ])
    expect(
      milestonesOf(ride(now, { virtualDistanceMeters: 270_000, trainerActiveSeconds: null }), past),
    ).toEqual([])
  })

  it('marks 10, 25, 50 and 100 Rides, then every 50', () => {
    const past = Array.from({ length: 199 }, (_, i) => ride(daysAgo(200 - i)))
    const marked = past
      .map((_, i) => i + 1)
      .filter((n) =>
        milestonesOf(ride(now), past.slice(0, n - 1)).some((m) => m.kind === 'rideCount'),
      )
    expect(marked).toEqual([10, 25, 50, 100, 150])
  })

  it('needs three past Rides and a whole minute more for the longest', () => {
    const next = ride(now, { trainerActiveSeconds: 1860 })
    expect(milestonesOf(next, three().slice(1))).toEqual([])
    expect(milestonesOf(next, three())).toEqual([
      { kind: 'longestRide', value: 1860, previous: 1800, previousAtMs: daysAgo(8) },
    ])
    expect(milestonesOf(ride(now, { trainerActiveSeconds: 1859 }), three())).toEqual([])
  })

  it('earns nothing for an ordinary Ride', () => {
    expect(milestonesOf(ride(now, { peaks: { 600: 190 } }), three())).toEqual([])
  })
})

describe('the weekly Chain goal', () => {
  const quick = {
    type: 'Threshold',
    records: [],
    minutesRidden: 20,
    repScale: 1,
    forfeited: false,
  } as RideResult

  it('is met by the one Ride that reaches it, which earns no extra Rep for that', () => {
    let profile = { ...newProfile(), chainGoal: 2 }
    const reports = ['2026-12-21', '2026-12-22', '2026-12-23'].map((date) => {
      const result = applyRide(profile, quick, date)
      profile = { ...result.profile }
      return result.report
    })
    expect(reports.map((r) => r.chainGoalMet ?? false)).toEqual([false, true, false])
    // The same Chain, whether or not the Ride is the one that meets the goal.
    const before = applyRide({ ...newProfile(), chainGoal: 2 }, quick, '2026-12-21').profile
    expect(applyRide(before, quick, '2026-12-22').report.rep).toEqual(
      applyRide({ ...before, chainGoal: 7 }, quick, '2026-12-22').report.rep,
    )
  })

  /** Rides the days of one week in order, changing the goal before a Ride where a number is given. */
  function week(start: number, days: (number | 'ride')[], from: Profile = newProfile()) {
    let profile = setChainGoal(from, start, '2026-12-21')
    let day = 21
    const met: boolean[] = []
    for (const step of days) {
      const date = `2026-12-${day}`
      if (step === 'ride') {
        const result = applyRide(profile, quick, date)
        profile = result.profile
        met.push(result.report.chainGoalMet ?? false)
        day++
      } else profile = setChainGoal(profile, step, date)
    }
    return { profile, met }
  }
  /** A Chain that was kept up last week, so this week is not the free first one. */
  const running = (): Profile => ({
    ...newProfile(),
    chain: {
      length: 3,
      lastRideDay: '2026-12-18',
      week: { monday: '2026-12-14', rides: 3, goal: 1, target: 1, met: true },
    },
  })

  it('is not met a second time when the goal is raised after it was met', () => {
    expect(week(2, ['ride', 'ride', 3, 'ride', 'ride'], running()).met).toEqual([
      false,
      true,
      false,
      false,
    ])
  })

  it('is met by the next Ride when the goal is lowered to days already ridden', () => {
    expect(week(4, ['ride', 'ride', 2, 'ride', 'ride'], running()).met).toEqual([
      false,
      false,
      true,
      false,
    ])
  })

  it('keeps this week’s goal when it is raised before it is met', () => {
    expect(week(2, ['ride', 4, 'ride', 'ride'], running()).met).toEqual([false, true, false])
  })

  it('asks for the goal the rider set in the free first week of a Chain', () => {
    expect(week(3, ['ride', 'ride', 'ride', 'ride']).met).toEqual([false, false, true, false])
  })

  it('is met once in a week saved before the app noted it', () => {
    const before = (rides: number): Profile => ({
      ...newProfile(),
      chain: {
        length: 3,
        lastRideDay: '2026-12-20',
        week: { monday: '2026-12-21', rides, goal: 2 },
      },
    })
    expect(week(2, ['ride', 'ride'], before(1)).met).toEqual([true, false])
    expect(week(2, ['ride'], before(2)).met).toEqual([false])
  })

  it('stays marked through a Backup', () => {
    const { profile } = week(2, ['ride', 'ride'], running())
    expect(parseProfile(JSON.parse(JSON.stringify(profile)), 'profile').chain.week).toMatchObject({
      target: 2,
      met: true,
    })
  })

  it('is worded as the length of the Chain, which counts days and not Rides', () => {
    expect(describeMilestone({ kind: 'chainGoal', value: 6 })).toEqual({
      title: 'Chain 6',
      detail: 'Weekly goal met',
    })
  })

  it('is a milestone even on the pads', () => {
    const met = ride(now, {
      trainerActiveSeconds: null,
      summary: { report: { chainGoalMet: true, chainAfter: 6 } },
    })
    expect(milestonesOf(met, [])).toEqual([{ kind: 'chainGoal', value: 6 }])
  })
})

it('words a milestone with the old value and its date', () => {
  const on = new Date(daysAgo(34)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  expect(
    describeMilestone({
      kind: 'power90Days',
      seconds: 600,
      value: 256,
      previous: 249,
      previousAtMs: daysAgo(34),
    }),
  ).toEqual({
    title: 'Best 10 min in 90 days: 256 W',
    detail: `7 W more than ${on}`,
  })
  expect(
    describeMilestone({
      kind: 'bestLap',
      value: 206,
      name: 'Furnace',
      previous: 207.5,
      previousAtMs: daysAgo(34),
    }),
  ).toEqual({
    title: 'Best lap ever on Furnace: 3:26.00',
    detail: `1.50 s faster than ${on}`,
  })
})

describe('saved milestones', () => {
  const pending = Promise.resolve()
  const tenth = () => ride(now, { bossWon: true })
  const saveNine = () =>
    AsyncStorage.multiSet(
      Array.from({ length: 9 }, (_, i) => [
        `badDogBikes.ride.v1.${daysAgo(i + 1)}`,
        JSON.stringify(ride(daysAgo(i + 1))),
      ]),
    )

  beforeEach(() => AsyncStorage.clear())

  it('are stored with the Ride and come back from a Backup', async () => {
    await saveNine()
    const { entry } = await keepRide(tenth(), undefined, { pending })
    expect(kinds(entry.milestones!)).toEqual(['bossDepth', 'rideCount'])
    const [stored] = await loadRides()
    expect(parseEntry(JSON.parse(JSON.stringify(stored)), 'ride').milestones).toEqual(
      entry.milestones,
    )
  })

  it('all come back from a Backup, whatever their kind', () => {
    const every: Record<MilestoneKind, true> = {
      bestLap: true,
      routeBest: true,
      powerAllTime: true,
      bossDepth: true,
      courseWin: true,
      power90Days: true,
      longestRide: true,
      rideCount: true,
      distance: true,
      chainGoal: true,
    }
    const saved = Object.keys(every).map((kind) => ({
      kind: kind as MilestoneKind,
      value: 256.5,
      seconds: 1200 as const,
      name: 'Old La Honda, 2 laps',
      previous: 249,
      previousAtMs: daysAgo(34),
    }))
    const quick = {
      type: 'Threshold',
      records: [],
      minutesRidden: 20,
      repScale: 1,
      forfeited: false,
    } as RideResult
    const { report } = applyRide({ ...newProfile(), chainGoal: 1 }, quick, '2026-12-25')
    const parsed = parseEntry(
      JSON.parse(JSON.stringify({ ...trainingEntry(quick, report, now), milestones: saved })),
      'ride',
    )
    expect(parsed.milestones).toEqual(saved)
    expect(parsed.kind === 'training' && parsed.summary?.report.chainGoalMet).toBe(true)
  })

  it('never stop the Ride being saved', async () => {
    jest.spyOn(milestones, 'milestonesOf').mockImplementationOnce(() => {
      throw new Error('bug')
    })
    await keepRide(tenth(), undefined, { pending })
    expect(await loadRides()).toHaveLength(1)
  })

  it('are left out when past Rides cannot be loaded, since every one would look like a first', async () => {
    jest.mocked(AsyncStorage.getAllKeys).mockRejectedValueOnce(new Error('broken'))
    expect((await keepRide(tenth(), undefined, { pending })).entry.milestones).toBeUndefined()
  })

  it.each([
    ['an unknown kind', { kind: 'free', value: 1 }],
    ['an endless value', { kind: 'distance', value: Infinity }],
    ['an unknown duration', { kind: 'powerAllTime', value: 1, seconds: 7 }],
    ['a date no calendar holds', { kind: 'longestRide', value: 1, previousAtMs: 9e15 }],
    ['a long name', { kind: 'bestLap', value: 1, name: 'x'.repeat(101) }],
    ['a name that is not plain', { kind: 'bestLap', value: 1, name: 'a\nb' }],
  ])('are refused from a Backup with %s', (_, bad) => {
    expect(() => parseEntry(ride(now, { milestones: [bad] }), 'ride')).toThrow('ride.milestones[0]')
  })

  it('are refused from a Backup in an endless list', () => {
    expect(() =>
      parseEntry(
        ride(now, { milestones: Array(21).fill({ kind: 'rideCount', value: 10 }) }),
        'ride',
      ),
    ).toThrow('ride.milestones')
  })
})
