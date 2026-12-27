import type { TrapResult } from '../route/speedTraps'
import { routes } from '../race/routes'
import {
  achievements,
  countRide,
  entryFacts,
  freshAchievements,
  liveAchievements,
  raceFacts,
  restoreAchievements,
  routeFacts,
  type AchievementId,
  type Achievements,
  type RideFacts,
} from './achievements'
import type { RaceResult } from './profile'
import type { RideEntry } from './rideHistory'

/** A Wednesday, at noon. */
const day = '2026-12-16'
const at = (time: string, on = day) => new Date(`${on}T${time}`).getTime()
const facts = (extra: Partial<RideFacts> = {}): RideFacts => ({
  atMs: at('12:00'),
  day,
  onTrainer: true,
  finished: true,
  minutes: 30,
  seconds: 1800,
  meters: 15_000,
  laps: 1,
  chain: 1,
  corners: { results: [], targets: [] },
  depths: {},
  ...extra,
})
const earnedBy = (ride: Partial<RideFacts>, before: Achievements = freshAchievements()) =>
  countRide(before, facts(ride)).earned
/** Every one of them, in turn. */
function after(rides: Partial<RideFacts>[], before = freshAchievements()) {
  const earned: AchievementId[][] = []
  let now = before
  for (const ride of rides) {
    const step = countRide(now, facts(ride))
    now = step.achievements
    earned.push(step.earned)
  }
  return { earned, now }
}

const pass = (index: number, extra: Partial<TrapResult> = {}): TrapResult => ({
  index,
  cleared: true,
  spill: null,
  speedKmh: 20,
  at: index,
  ...extra,
})
const spill = (index: number, kind: TrapResult['spill'], speedKmh = 40): TrapResult => ({
  index,
  cleared: false,
  spill: kind,
  speedKmh,
  at: index,
})
const corners = (...results: TrapResult[]) => ({
  onTrainer: false,
  corners: { results, targets: [30, 30, 30, 30] },
})
const race = (extra: Partial<RaceResult> = {}): RaceResult => ({
  track: 'furnace',
  laps: 1,
  lapMeters: 8000,
  finished: true,
  place: 1,
  seconds: 800,
  warmupSeconds: 0,
  cardsEnabled: true,
  cardsPlayed: 1,
  difficulty: 4,
  standings: [
    { name: 'You', you: true, seconds: 800, meters: 8000 },
    { name: 'Rex', you: false, seconds: 805, meters: 8000 },
  ],
  ...extra,
})
const moment = { atMs: at('12:00'), day, chain: 0, depths: {} }

test('the list is the one the rider approved', () => {
  expect(achievements).toHaveLength(60)
  expect(new Set(achievements.map((a) => a.id)).size).toBe(60)
  expect(achievements.reduce((sum, a) => sum + a.rep, 0)).toBe(20_550)
})

describe('corners', () => {
  it('tells the first corner from the others, and each kind of Spill apart', () => {
    expect(earnedBy(corners(spill(0, 'wipeout'), pass(1)))).toEqual(['first-corner', 'wipeout'])
    expect(earnedBy(corners(pass(0), spill(1, 'flat')))).toEqual(['flat'])
    expect(earnedBy(corners(spill(0, 'chain'), spill(1, 'flat')))).toEqual([
      'first-corner',
      'flat',
      'chain-drop',
      'flat-and-chain',
    ])
  })

  it('knows the first corner of a Time Trial, which starts part way round', () => {
    expect(earnedBy(corners(spill(3, 'fishtail')))).toEqual(['first-corner', 'fishtail'])
  })

  it('knows the same corner on the next lap', () => {
    expect(earnedBy(corners(pass(0), spill(1, 'spinout'), spill(5, 'spinout')))).toEqual([
      'spinout',
      'same-corner',
    ])
    expect(earnedBy(corners(pass(0), spill(1, 'spinout'), spill(6, 'spinout')))).toEqual([
      'spinout',
    ])
  })

  it('counts from 25 km/h over the target', () => {
    expect(earnedBy(corners(pass(0), spill(1, 'flat', 54.9)))).toEqual(['flat'])
    expect(earnedBy(corners(pass(0), spill(1, 'flat', 55)))).toEqual(['flat', 'way-too-fast'])
  })

  it('wants every corner clean, without luck, and a finish', () => {
    const clean = [0, 1, 2, 3].map((i) => pass(i))
    expect(earnedBy(corners(...clean))).toEqual(['clean'])
    expect(earnedBy({ ...corners(...clean), finished: false })).toEqual([])
    expect(earnedBy(corners(...clean.slice(1), pass(4, { lucky: true })))).toEqual(['lucky'])
    expect(earnedBy(corners(...clean.slice(1)))).toEqual([])
  })

  it('pops up during a Ride only what the Ride then pays for', () => {
    const results = [spill(0, 'wipeout')]
    const live = liveAchievements(results, 'route-crit', freshAchievements())
    const paid = countRide(
      freshAchievements(),
      raceFacts(race({ track: 'route-crit', traps: results, place: 2 }), moment),
    )
    expect(live).toEqual(['first-corner', 'wipeout'])
    expect(paid.earned).toEqual(expect.arrayContaining(live))
    expect(liveAchievements(results, 'route-crit', paid.achievements)).toEqual([])
    expect(liveAchievements(results, 'route-crit', null)).toEqual([])
  })
})

describe('Races', () => {
  const earned = (extra: Partial<RaceResult>) =>
    countRide(freshAchievements(), raceFacts(race(extra), moment)).earned
  const against = (seconds: number | null, meters = 8000): Partial<RaceResult> => ({
    standings: [
      { name: 'You', you: true, seconds: 800, meters: 8000 },
      { name: 'Rex', you: false, seconds, meters },
    ],
  })

  it('tells a close win from an easy one, also over rivals still riding', () => {
    expect(earned(against(800.4))).toEqual(['close-win'])
    expect(earned(against(800.5))).toEqual([])
    expect(earned(against(830))).toEqual(['easy-win'])
    // 10 m/s: 290 m is 29 s, 310 m is 31 s.
    expect(earned(against(null, 7710))).toEqual([])
    expect(earned(against(null, 7690))).toEqual(['easy-win'])
  })

  it('knows a narrow second place', () => {
    const second = (mine: number) =>
      earned({
        place: 2,
        standings: [
          { name: 'Rex', you: false, seconds: 800, meters: 8000 },
          { name: 'You', you: true, seconds: mine, meters: 8000 },
          { name: 'Pip', you: false, seconds: null, meters: 7000 },
        ],
      })
    expect(second(800.3)).toEqual(['close-loss'])
    expect(second(801)).toEqual([])
  })

  it('counts no win or place for a Race left early', () => {
    expect(earned({ finished: false, cardsPlayed: 0 })).toEqual([])
    expect(earned({ finished: false, place: 2 })).toEqual([])
    expect(earned({ place: 2 })).toEqual(['last'])
  })

  it('wants the Cards to have been on', () => {
    expect(earned({ cardsPlayed: 0 })).toEqual(['no-cards'])
    expect(earned({ cardsPlayed: 0, cardsEnabled: false })).toEqual([])
  })

  it('leaves the serious ones to a trainer', () => {
    const hardest = { difficulty: 10, trainerActiveSeconds: 800, virtualDistanceMeters: 8000 }
    expect(earned(hardest)).toEqual(['first-ride', 'race-win', 'win-hardest'])
    expect(earned({ difficulty: 10 })).toEqual([])
  })
})

describe('totals', () => {
  it('unlock once, on the Ride that reaches them', () => {
    const { earned } = after(
      Array.from({ length: 12 }, (_, i) => ({
        day: `2026-10-${String(2 * i + 1).padStart(2, '0')}`,
        meters: 1000,
      })),
    )
    expect(earned.map((ids, i) => (ids.length ? [i + 1, ids] : null)).filter(Boolean)).toEqual([
      [1, ['first-ride']],
      [10, ['rides-10']],
    ])
  })

  it('keep the distance of a Ride left early, but not the Ride', () => {
    const { earned, now } = after([{ finished: false, meters: 100_000 }])
    expect(earned).toEqual([['km-100']])
    expect(now.tally.rides).toBe(0)
  })

  it('want 7 days of one week, Monday to Sunday', () => {
    const days = (from: number) =>
      Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-${String(from + i).padStart(2, '0')}` }))
    expect(after(days(14)).earned.at(-1)).toContain('full-week')
    expect(after(days(15)).earned.flat()).not.toContain('full-week')
    expect(after(days(14).map((d) => ({ ...d, minutes: 19 }))).earned.flat()).not.toContain(
      'full-week',
    )
  })

  it('want two finished Rides on one day', () => {
    expect(after([{}, { day: '2026-12-17' }]).earned[1]).toEqual([])
    expect(after([{}, { finished: false }]).earned[1]).toEqual([])
    expect(after([{}, {}]).earned[1]).toEqual(['two-a-day'])
  })

  it('want every Route', () => {
    const rides = routes.map(({ id }, i) => ({
      day: `2026-10-${String(i + 10)}`,
      meters: 0,
      route: { id, climbMeters: 0, beatGhost: false },
    }))
    const { earned } = after(rides)
    expect(earned.slice(0, -1).flat()).not.toContain('all-routes')
    expect(earned.at(-1)).toContain('all-routes')
  })
})

test('the clock and the calendar', () => {
  const pads = { onTrainer: false }
  expect(earnedBy({ ...pads, atMs: at('00:00') })).toEqual(['midnight'])
  expect(earnedBy({ ...pads, atMs: at('04:00') })).toEqual(['dawn'])
  expect(earnedBy({ ...pads, atMs: at('06:00') })).toEqual([])
  expect(earnedBy({ ...pads, day: '2026-11-13' })).toEqual(['friday-13'])
  expect(earnedBy({ ...pads, day: '2026-12-13' })).toEqual([])
  expect(earnedBy({ ...pads, day: '2026-12-25' })).toEqual(['25-dec'])
})

test('a Time Trial only beats a Ghost that was there and slower', () => {
  const trial = (ghost: number | null, lap = 200) =>
    countRide(
      freshAchievements(),
      routeFacts(
        {
          result: {
            routeId: 'route-crit',
            laps: 2,
            minutesRidden: 8,
            finishSeconds: null,
            lengthMeters: 3600,
            climbMeters: 0,
            lapTimes: [210, lap],
            timeTrial: { finished: true, bestLapSeconds: lap, attempts: 2 },
            trainerActiveSeconds: 480,
          },
          traps: [],
          ghostBefore: ghost === null ? null : { seconds: ghost, samples: [] },
        },
        moment,
      ),
    ).earned
  expect(trial(205)).toContain('beat-ghost')
  expect(trial(199)).not.toContain('beat-ghost')
  expect(trial(null)).not.toContain('beat-ghost')
})

test('the oldest saved Rides, which have no summary, count for what they say', () => {
  const common = {
    version: 1 as const,
    id: at('12:00'),
    finishedAtMs: at('12:00'),
    minutesRidden: 30,
    rep: 1,
    averageWatts: null,
    fitFile: null,
    trainerDistanceMeters: null,
    trainerActiveSeconds: 1800,
  }
  const entries: RideEntry[] = [
    {
      ...common,
      kind: 'training',
      rideType: 'Threshold',
      depth: 8,
      passes: 2,
      challenges: 3,
      bossWon: true,
      forfeited: false,
    },
    {
      ...common,
      kind: 'race',
      course: 'furnace',
      laps: 1,
      finished: true,
      place: 1,
      fieldSize: 4,
      seconds: 900,
    },
    { ...common, kind: 'route', routeId: 'gone', laps: 1, finishSeconds: null, isBest: false },
    { ...common, kind: 'ramp', ftp: 250 },
  ]
  expect(entries.map((entry) => countRide(freshAchievements(), entryFacts(entry)).earned)).toEqual([
    ['first-ride', 'depth-goal'],
    ['first-ride', 'race-win'],
    [],
    ['first-ride', 'ramp-test'],
  ])
})

test('a damaged save keeps what can be used', () => {
  expect(restoreAchievements(undefined)).toBeNull()
  expect(
    restoreAchievements({
      unlocked: [{ id: 'gone', atMs: 1 }, { id: 'flat', atMs: 5 }, { id: 'flat', atMs: 9 }, null],
      tally: { rides: 'x', meters: 12, week: { lastDay: 'never', days: 3 } },
    }),
  ).toEqual({
    ...freshAchievements(),
    unlocked: [{ id: 'flat', atMs: 5 }],
    tally: { ...freshAchievements().tally, meters: 12 },
  })
})
