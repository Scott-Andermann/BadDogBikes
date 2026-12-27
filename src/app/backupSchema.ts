// What a backup file may hold. Each parser builds new values from the fields the app knows, so a file can never bring in anything else.
import { peakSeconds, type PeakSeconds, type Peaks, type RideNumbers } from '../core/ride-metrics'
import { ftpLimits } from '../game/rampTest'
import { item, type Slot } from '../progression/catalog'
import { tuning } from '../progression/tuning'
import { difficultyTuning } from '../racing/difficulty'
import {
  array,
  boolean,
  check,
  day,
  integer,
  Invalid,
  literal,
  nullable,
  number,
  object,
  oneOf,
  optional,
  orElse,
  pattern,
  record,
  text,
  type Parse,
} from './backupParse'
import type { Grade } from '../design/theme'
import { isAchievementId, type AchievementId, type Achievements, type Tally } from './achievements'
import type { BestLap } from './bestLap'
import type { ClimbTime } from './climbs'
import type { Milestone, MilestoneKind } from './milestones'
import type { ChallengeResult } from '../game/ledger'
import {
  riderKgRange,
  type Earnings,
  type Offer,
  type Profile,
  type RaceResult,
  type RampRide,
  type RideReport,
  type RideResult,
  type RouteReport,
  type RouteResult,
} from './profile'
import type { RideEntry } from './rideHistory'
import type { SpeedTrap } from '../race/routes'
import type { TrapResult } from '../route/speedTraps'
import type { RouteRideEnd } from './RouteRideScreen'
import type { RideType } from './ridePlan'

/** An id the catalog has, for this slot. The catalog throws on any other, so a profile holding one would crash the app. */
const itemFor =
  (slot: Slot): Parse<string> =>
  (value, path) => {
    try {
      if (typeof value === 'string' && item(value).slot === slot) return value
    } catch {
      // Not in the catalog.
    }
    throw new Invalid(path, `an item for the ${slot} slot`)
  }
const anyItem: Parse<string> = (value, path) => {
  try {
    if (typeof value === 'string') {
      item(value)
      return value
    }
  } catch {
    // Not in the catalog.
  }
  throw new Invalid(path, 'an item in the catalog')
}

const regions: RideType[] = ['Threshold', 'Endurance', 'VO2 Max']
const count = integer(0, 1_000_000_000)
const level = integer(difficultyTuning.least, difficultyTuning.most)

const offer: Parse<Offer> = object({
  // Legend Ranks go on for ever.
  rank: integer(1, 1_000_000_000),
  itemIds: array(anyItem, 12, 1),
  bonus: optional(oneOf('depth', 'ftpTest')),
})

const chain = object({
  length: integer(0, 100_000),
  lastRideDay: nullable(day),
  week: nullable(
    object({
      monday: day,
      rides: integer(0, 7),
      goal: integer(tuning.chainGoal.min, tuning.chainGoal.max),
      target: optional(integer(tuning.chainGoal.min, tuning.chainGoal.max)),
      met: optional(boolean),
    }),
  ),
})

const unique = (ids: string[]) => new Set(ids).size === ids.length

/** An Achievement this version doesn't know is left out: a newer version may have made the file. */
const knownIds: Parse<AchievementId[]> = (value, path) =>
  [...new Set(array(text(100, 1), 1000)(value, path))].filter(isAchievementId)

const total = number(0, 1_000_000_000_000)
const courseIds = check(array(text(100, 1), 1000), unique, 'no repeats')
const regionList = check(array(oneOf(...regions), regions.length), unique, 'no repeats')
const tally: Parse<Tally> = object({
  rides: count,
  seconds: total,
  meters: total,
  climbMeters: total,
  raceWins: count,
  raceSeconds: count,
  raceLasts: count,
  spills: count,
  coursesWon: courseIds,
  routesFinished: courseIds,
  regions: regionList,
  bosses: regionList,
  week: nullable(object({ lastDay: day, days: integer(1, 7) })),
  today: nullable(object({ day, rides: count })),
})
const achievements: Parse<Achievements> = (value, path) => {
  const { unlocked, ...rest } = object({
    // The last date a calendar can hold.
    unlocked: array(object({ id: text(100, 1), atMs: integer(0, 8_640_000_000_000_000) }), 1000),
    tally,
    fromPast: count,
  })(value, path)
  const seen = new Set<string>()
  return {
    ...rest,
    unlocked: unlocked.flatMap(({ id, atMs }) =>
      isAchievementId(id) && !seen.has(id) && seen.add(id) ? [{ id, atMs }] : [],
    ),
  }
}

const profileFields: Parse<Profile> = object({
  version: literal(1),
  rep: number(0, 1_000_000_000),
  owned: check(array(anyItem, 200), unique, 'no repeats'),
  rig: object({
    dog: itemFor('dog'),
    move: itemFor('move'),
    bike: itemFor('bike'),
    head: nullable(itemFor('head')),
    neck: nullable(itemFor('neck')),
    trail: nullable(itemFor('trail')),
  }),
  chain,
  chainGoal: integer(tuning.chainGoal.min, tuning.chainGoal.max),
  pendingOffers: array(offer, 100),
  depths: object(
    Object.fromEntries(regions.map((region) => [region, integer(1, 1_000_000)])) as Record<
      RideType,
      Parse<number>
    >,
  ),
  rideCount: count,
  // About a thousand years either way: every date the app makes from it keeps a four-digit year, which is all `day` accepts.
  dayOffset: integer(-365_000, 365_000),
  ftp: number(ftpLimits.min, ftpLimits.max),
  ftpSource: nullable(oneOf('entered', 'estimated', 'tested')),
  ftpTested: boolean,
  riderKg: number(riderKgRange.min, riderKgRange.max),
  // Backups from before difficulty levels lack it.
  raceDifficulty: orElse(level, difficultyTuning.initial),
  voiceCards: boolean,
  trapSounds: boolean,
  trapVolume: check(number(0, 1), (volume) => volume > 0, 'above 0 and up to 1'),
  // Backups from before the braking settings lack them.
  brakePrompts: orElse(boolean, false),
  brakeOnEase: orElse(boolean, false),
  lapTimeDisplay: oneOf('all', 'personalBest', 'off'),
  routeBests: record(
    check(number(0, 10_000_000), (seconds) => seconds > 0, 'above 0'),
    5000,
    200,
  ),
  // Backups from before Achievements lack them; they are then counted from its Rides.
  achievements: orElse(nullable(achievements), null),
})

/** Picking an item clears the one Offer it is in, so an item owned already or offered twice would leave the Garage stuck. */
export const parseProfile: Parse<Profile> = check(
  profileFields,
  (profile) => unique([...profile.owned, ...profile.pendingOffers.flatMap((o) => o.itemIds)]),
  'Offers of items not owned yet, each offered once',
)

// Ride history. A number is as big as anything a Ride could plausibly hold, and the lists are as long as anything a Ride could plausibly make.
const amount = number(-1_000_000_000, 1_000_000_000)
const seconds = number(0, 10_000_000)
const meters = number(0, 100_000_000)
const grade: Parse<Grade> = oneOf('Grey', 'Cyan', 'Magenta', 'Gold')
const name = text(500, 1)
/** A trainer reports a signed 16-bit number of watts, never below 0, so no figure made from them is higher. */
const watts = number(0, 32_767)
/** A Race has as many laps as the rider typed, on a Region track or a loop. */
const raceLapCount = integer(1, Number.MAX_SAFE_INTEGER)

const trainerMetrics = {
  trainerActiveSeconds: optional(seconds),
  trainerDistanceMeters: optional(meters),
  virtualDistanceMeters: optional(meters),
}

const repBreakdown = object({
  challengeRep: amount,
  upgradeRep: amount,
  ridingRep: amount,
  bossRep: amount,
  chainRep: amount,
  routeRep: orElse(amount, 0),
  raceRep: orElse(amount, 0),
  achievementRep: optional(amount),
  total: amount,
})

const earningsShape = {
  rep: repBreakdown,
  repBefore: number(0, 1_000_000_000),
  repAfter: number(0, 1_000_000_000),
  chainBefore: integer(0, 100_000),
  chainAfter: integer(0, 100_000),
  chainBonusEligible: boolean,
  qualifying: boolean,
  newOffers: array(offer, 100),
  chainGoalMet: optional(boolean),
  achievements: optional(knownIds),
}
const earnings: Parse<Earnings> = object(earningsShape)

const rideReport: Parse<RideReport> = object({
  ...earningsShape,
  depthBefore: integer(1, 1_000_000),
  depthAfter: integer(1, 1_000_000),
  bossWon: boolean,
})

const routeReport: Parse<RouteReport> = object({
  ...earningsShape,
  previousBest: nullable(seconds),
  isBest: boolean,
})

const challenge: Parse<ChallengeResult> = object({
  grade,
  paidGrade: optional(grade),
  streak: integer(0, 1_000_000),
  passed: boolean,
  raceWon: boolean,
  isBoss: boolean,
  shieldUsed: boolean,
  bumped: boolean,
  streakCap: optional(number(0, 100)),
  bonusRep: orElse(amount, 0),
  repMultiplier: orElse(amount, 1),
})

const trainingResult: Parse<Omit<RideResult, 'recording'>> = object({
  type: oneOf(...regions),
  records: array(challenge, 10_000),
  // The first saved summaries had none; nothing shown from history uses it.
  repScale: optional(number(0, 1000)) as Parse<number>,
  minutesRidden: number(0, 100_000),
  forfeited: boolean,
  ...trainerMetrics,
})

const trapResult: Parse<TrapResult> = object({
  index: integer(0, 100_000),
  cleared: boolean,
  lucky: optional(check(boolean, (lucky) => lucky, 'true') as Parse<true>),
  spill: optional(nullable(oneOf('fishtail', 'spinout', 'wipeout', 'flat', 'chain'))),
  penaltySeconds: optional(seconds),
  speedKmh: number(0, 1000),
  at: orElse(seconds, 0),
})

const raceResult: Parse<Omit<RaceResult, 'recording'>> = object({
  track: text(100, 1) as Parse<RaceResult['track']>,
  laps: raceLapCount,
  lapMeters: meters,
  lapTimes: optional(array(seconds, 10_000)),
  finished: boolean,
  place: integer(1, 100),
  seconds,
  warmupSeconds: orElse(seconds, 0),
  cardsEnabled: optional(boolean),
  cardsPlayed: integer(0, 1_000_000),
  difficulty: optional(level),
  // The Race summary shows the winner and the rider, so a Race without both would crash it.
  standings: check(
    // Rivals line up behind the start line, so a Race left there has distances below 0.
    array(
      object({
        name,
        you: boolean,
        seconds: nullable(seconds),
        meters: number(-1000, 100_000_000),
        penaltySeconds: optional(seconds),
      }),
      100,
      1,
    ),
    (rows) => rows.filter((row) => row.you).length === 1,
    'the rider exactly once',
  ),
  traps: optional(array(trapResult, 100_000)),
  ...trainerMetrics,
})

const routeResult: Parse<RouteResult> = object({
  lapTimes: optional(array(seconds, 10_000)),
  routeId: text(100, 1),
  laps: integer(1, 10_000),
  minutesRidden: number(0, 100_000),
  finishSeconds: nullable(seconds),
  lengthMeters: meters,
  climbMeters: meters,
  timeTrial: optional(
    object({ finished: boolean, bestLapSeconds: nullable(seconds), attempts: count }),
  ),
  runUpSeconds: optional(seconds),
  ...trainerMetrics,
})

/** On a loop a zone may begin before the line, so these can be negative. */
const along = number(-100_000_000, 100_000_000)
const speedTrap: Parse<SpeedTrap> = object({
  id: text(100, 1),
  brakeMeters: along,
  cornerMeters: along,
  exitMeters: along,
  targetKmh: number(0, 1000),
})

const rampResult: Parse<Omit<RampRide, 'recording'>> = object({
  minutesRidden: number(0, 100_000),
  ftp: nullable(watts),
  bestMinuteWatts: nullable(watts),
  demo: optional(boolean),
  ...trainerMetrics,
})

const routeEnd: Parse<Omit<RouteRideEnd, 'recording' | 'ghostBefore' | 'courseEnd'>> = object({
  result: routeResult,
  traps: array(trapResult, 100_000),
  ridingSeconds: optional(seconds),
})

export const fitFilePattern = /^badDogBikes-\d{4}-\d{2}-\d{2}-\d{6}\.fit$/

const rideNumbers: Parse<RideNumbers> = object({
  ridingSeconds: seconds,
  averageWatts: watts,
  weightedWatts: nullable(watts),
  intensity: nullable(number(0, 1000)),
  load: nullable(number(0, 100_000)),
  workKj: number(0, 1_000_000_000),
  zoneSeconds: array(seconds, 6, 6) as Parse<RideNumbers['zoneSeconds']>,
})

const peaks: Parse<Peaks> = object(
  Object.fromEntries(peakSeconds.map((duration) => [duration, optional(watts)])),
)

const bestLap: Parse<BestLap> = object({
  seconds,
  startSeconds: seconds,
  startMeters: meters,
  lapMeters: meters,
  solo: boolean,
  road: text(100, 1),
})

const climb: Parse<ClimbTime> = object({
  startMeters: meters,
  endMeters: meters,
  seconds,
  averageWatts: nullable(watts),
})

/** A course's name, shown as text: short, on one line. */
const plainName = check(text(100, 1), (value) => !/\p{Cc}/u.test(value), 'no control characters')
const figure = number(0, 1_000_000_000)
const peakDuration = check(
  figure,
  (value) => (peakSeconds as readonly number[]).includes(value),
  'a power best duration',
) as Parse<PeakSeconds>
const milestone: Parse<Milestone> = object({
  kind: oneOf<MilestoneKind>(
    'bestLap',
    'routeBest',
    'powerAllTime',
    'bossDepth',
    'courseWin',
    'power90Days',
    'longestRide',
    'rideCount',
    'distance',
    'chainGoal',
  ),
  value: figure,
  seconds: optional(peakDuration),
  name: optional(plainName),
  previous: optional(figure),
  // The last date a calendar can hold.
  previousAtMs: optional(integer(1, 8_640_000_000_000_000)),
})

const entryCommon = {
  version: literal(1),
  id: integer(1, Number.MAX_SAFE_INTEGER),
  finishedAtMs: integer(1, Number.MAX_SAFE_INTEGER),
  minutesRidden: number(0, 100_000),
  virtualDistanceMeters: optional(nullable(meters)),
  trainerDistanceMeters: optional(nullable(meters)),
  trainerActiveSeconds: optional(nullable(seconds)),
  rep: amount,
  averageWatts: nullable(watts),
  /** Exactly what `fitFileName` makes: nothing else may name a file in this browser. */
  fitFile: nullable(pattern(fitFilePattern, 'a FIT file name this app makes')),
  riderFtp: optional(number(ftpLimits.min, ftpLimits.max)),
  riderKg: optional(number(riderKgRange.min, riderKgRange.max)),
  numbers: optional(rideNumbers),
  peaks: optional(peaks),
  bestLap: optional(bestLap),
  climbs: optional(array(climb, 1000)),
  hasHeartRate: optional(boolean),
  milestones: optional(array(milestone, 20)),
}

const entryKinds = {
  training: object({
    ...entryCommon,
    kind: oneOf('training'),
    rideType: oneOf(...regions),
    depth: integer(1, 1_000_000),
    passes: integer(0, 10_000),
    challenges: integer(0, 10_000),
    bossWon: boolean,
    forfeited: boolean,
    summary: optional(object({ ride: trainingResult, report: rideReport })),
  }),
  race: object({
    ...entryCommon,
    kind: oneOf('race'),
    course: text(100, 1) as Parse<RaceResult['track']>,
    laps: raceLapCount,
    finished: boolean,
    place: integer(1, 100),
    fieldSize: integer(1, 100),
    seconds,
    summary: optional(object({ race: raceResult, report: earnings, courseName: name })),
  }),
  route: object({
    ...entryCommon,
    kind: oneOf('route'),
    routeId: text(100, 1),
    laps: integer(1, 10_000),
    finishSeconds: nullable(seconds),
    isBest: boolean,
    summary: optional(
      object({
        layout: object({ name, traps: array(speedTrap, 1000) }),
        end: routeEnd,
        report: routeReport,
      }),
    ),
  }),
  ramp: object({
    ...entryCommon,
    kind: oneOf('ramp'),
    ftp: nullable(watts),
    summary: optional(object({ ride: rampResult, earnings, currentFtp: watts })),
  }),
}

export const parseEntry: Parse<RideEntry> = (value, path) => {
  const kind =
    typeof value === 'object' && value !== null ? (value as { kind?: unknown }).kind : undefined
  if (kind !== 'training' && kind !== 'race' && kind !== 'route' && kind !== 'ramp')
    throw new Invalid(`${path}.kind`, 'training, race, route or ramp')
  const entry = entryKinds[kind](value, path) as RideEntry
  if (entry.id !== entry.finishedAtMs) throw new Invalid(`${path}.id`, 'the time the Ride finished')
  return entry
}

export const parseRides: Parse<RideEntry[]> = check(
  array(parseEntry, 1_000_000),
  (rides) => new Set(rides.map((ride) => ride.id)).size === rides.length,
  'no Ride twice',
)
