// The Achievements: what each one takes, and the running totals behind them. No Rep is paid here; see achievementRewards.
import { dayOf, mondayOf } from '../progression/chain'
import { tuning } from '../progression/tuning'
import { routes } from '../race/routes'
import type { TrapResult } from '../route/speedTraps'
import type { SpillKind } from '../route/spill'
import type { Earnings, RaceResult, RampRide, RideReport, RideResult } from './profile'
import { raceCourses } from './raceCourse'
import type { RideEntry } from './rideHistory'
import { rideTypes, type RideType } from './ridePlan'
import type { RouteRideEnd } from './RouteRideScreen'

/** What the totals need. Deleting a Ride leaves them alone. Those marked "trainer" leave out Rides on the pads. */
export type Tally = {
  /** Finished, trainer. */
  rides: number
  /** Trainer. */
  seconds: number
  /** Trainer. */
  meters: number
  /** Finished Route Rides, trainer. */
  climbMeters: number
  /** Trainer. */
  raceWins: number
  raceSeconds: number
  raceLasts: number
  spills: number
  /** Trainer, like the three below. */
  coursesWon: string[]
  routesFinished: string[]
  regions: RideType[]
  bosses: RideType[]
  /** Days this week with a long enough trainer Ride, and the last of them. */
  week: { lastDay: string; days: number } | null
  /** Finished Rides on the last day with one. */
  today: { day: string; rides: number } | null
}

export type Achievements = {
  /** In the order they were unlocked. */
  unlocked: { id: AchievementId; atMs: number }[]
  tally: Tally
  /** How many came from Rides saved before Achievements, until the rider has seen the news. */
  fromPast: number
}

const freshTally = (): Tally => ({
  rides: 0,
  seconds: 0,
  meters: 0,
  climbMeters: 0,
  raceWins: 0,
  raceSeconds: 0,
  raceLasts: 0,
  spills: 0,
  coursesWon: [],
  routesFinished: [],
  regions: [],
  bosses: [],
  week: null,
  today: null,
})
export const freshAchievements = (): Achievements => ({
  unlocked: [],
  tally: freshTally(),
  fromPast: 0,
})

/** `targets` holds the speed of each Speed Trap in one lap. */
type Corners = { results: readonly TrapResult[]; targets: readonly number[] }

/** One Ride, whether it just ended or was saved long ago. */
export type RideFacts = {
  atMs: number
  /** The rider's calendar day, which the demo can move. */
  day: string
  onTrainer: boolean
  finished: boolean
  minutes: number
  /** Trainer time and in-app distance; 0 on the pads. */
  seconds: number
  meters: number
  laps: number
  chain: number
  corners: Corners
  /** Depths open after the Ride, as far as they are known. */
  depths: Partial<Record<RideType, number>>
  training?: { region: RideType; bossWon: boolean; allPassed: boolean; gold: boolean }
  /** `margin` is the seconds between the rider and the winner, or the winner's lead over second. Null when unknown. */
  race?: {
    course: string
    place: number
    field: number
    margin: number | null
    difficulty: number
    cardsEnabled: boolean
    cardsPlayed: number
  }
  route?: { id: string; climbMeters: number; beatGhost: boolean }
  ramp?: { beatFtp: boolean }
}

type Check = (ride: RideFacts, tally: Tally) => boolean
type Entry = {
  id: string
  name: string
  how: string
  rep: number
  check: Check
  /** Known the moment a corner is judged. */ live?: (corners: Corners) => boolean
}

const serious = <I extends string>(
  id: I,
  name: string,
  how: string,
  rep: number,
  check: Check,
) => ({
  id,
  name,
  how,
  rep,
  check: ((ride, tally) => ride.onTrainer && check(ride, tally)) as Check,
})
const silly = <I extends string>(id: I, name: string, how: string, rep: number, check: Check) => ({
  id,
  name,
  how,
  rep,
  check,
})
const corner = <I extends string>(
  id: I,
  name: string,
  how: string,
  rep: number,
  live: (corners: Corners) => boolean,
) => ({ id, name, how, rep, live, check: ((ride) => live(ride.corners)) as Check })

const spilled = ({ results }: Corners) => results.filter((r) => r.spill)
const had = (kind: SpillKind) => (corners: Corners) => corners.results.some((r) => r.spill === kind)
const lucky = ({ results }: Corners) => results.filter((r) => r.lucky).length
const won = (ride: RideFacts) => ride.finished && ride.race?.place === 1
const last = ({ finished, race }: RideFacts) =>
  finished && !!race && race.field > 1 && race.place === race.field
const minutesOf = (ride: RideFacts) => Math.round(ride.seconds / 60)
const hourOf = (ride: RideFacts) => new Date(ride.atMs).getHours()
const isFriday13 = (day: string) => day.endsWith('-13') && new Date(`${day}T12:00`).getDay() === 5
const regionCount = Object.keys(rideTypes).length
const hour = 3600
const km = 1000

// The ids are saved, so they never change. Names tease; `how` stays hidden until it is unlocked.
const list = [
  serious('first-ride', 'Off the Leash', 'Finished your first Ride', 100, (_, t) => t.rides >= 1),
  serious('rides-10', 'Regular Walkies', 'Finished 10 Rides', 250, (_, t) => t.rides >= 10),
  serious('rides-50', 'Old Dog', 'Finished 50 Rides', 500, (_, t) => t.rides >= 50),
  serious(
    'rides-100',
    'Part of the Furniture',
    'Finished 100 Rides',
    1000,
    (_, t) => t.rides >= 100,
  ),
  serious('rides-250', 'Long in the Tooth', 'Finished 250 Rides', 1000, (_, t) => t.rides >= 250),
  serious(
    'km-100',
    'Following a Scent',
    'Rode 100 km in total',
    250,
    (_, t) => t.meters >= 100 * km,
  ),
  serious(
    'km-500',
    'Where’s Home Again?',
    'Rode 500 km in total',
    500,
    (_, t) => t.meters >= 500 * km,
  ),
  serious(
    'km-1000',
    'Worn-Out Paws',
    'Rode 1,000 km in total',
    1000,
    (_, t) => t.meters >= 1000 * km,
  ),
  serious(
    'hours-100',
    'Season Ticket',
    'Rode for 100 hours in total',
    1000,
    (_, t) => t.seconds >= 100 * hour,
  ),
  serious(
    'ride-60-min',
    'Dinner’s Gone Cold',
    'Rode 60 minutes in one Ride',
    250,
    (r) => r.finished && minutesOf(r) >= 60,
  ),
  serious(
    'ride-2-hours',
    'Dog Tired',
    'Rode 2 hours in one Ride',
    500,
    (r) => r.finished && minutesOf(r) >= 120,
  ),
  serious(
    'ride-40-km',
    'Lost Dog',
    'Rode 40 km in one Ride',
    500,
    (r) => r.finished && r.meters >= 40 * km,
  ),
  serious('race-win', 'Best in Show', 'Won a Race', 250, (_, t) => t.raceWins >= 1),
  serious('race-wins-10', 'Leader of the Pack', 'Won 10 Races', 500, (_, t) => t.raceWins >= 10),
  serious(
    'courses-won-5',
    'Marking My Territory',
    'Won Races on 5 different courses',
    500,
    (_, t) => t.coursesWon.length >= 5,
  ),
  serious(
    'win-hardest',
    'Big Bad Wolf',
    'Won a Race at Difficulty 10',
    1000,
    (r) => won(r) && r.race!.difficulty >= 10,
  ),
  serious(
    'all-bosses',
    'Three-Headed Dog',
    'Beat the Boss of every Region',
    500,
    (_, t) => t.bosses.length >= regionCount,
  ),
  serious('depth-goal', 'Buried Bone', `Reached Depth ${tuning.depthGoal} in a Region`, 500, (r) =>
    Object.values(r.depths).some((d) => d >= tuning.depthGoal),
  ),
  serious(
    'depth-goal-all',
    'Bottomless Bowl',
    `Reached Depth ${tuning.depthGoal} in every Region`,
    1000,
    (r) => Object.values(r.depths).filter((d) => d >= tuning.depthGoal).length >= regionCount,
  ),
  serious(
    'all-passed',
    'Perfect Recall',
    'Passed every Challenge in a Ride',
    250,
    (r) => r.finished && !!r.training?.allPassed,
  ),
  serious(
    'gold',
    'Good as Gold',
    'Earned a Gold Reward',
    250,
    (r) => r.finished && !!r.training?.gold,
  ),
  serious(
    'all-regions',
    'Varied Diet',
    'Finished a Ride in every Region',
    250,
    (_, t) => t.regions.length >= regionCount,
  ),
  serious('chain-30', 'Creature of Habit', 'Reached a Chain of 30', 500, (r) => r.chain >= 30),
  serious(
    'full-week',
    'Every Day Is Walk Day',
    'Rode on all 7 days of a week',
    500,
    (_, t) => (t.week?.days ?? 0) >= 7,
  ),
  serious('ramp-test', 'Know Thyself', 'Finished a Ramp Test', 250, (r) => r.finished && !!r.ramp),
  serious(
    'ftp-up',
    'New Tricks',
    'Beat your FTP in a Ramp Test',
    500,
    (r) => r.finished && !!r.ramp?.beatFtp,
  ),
  serious(
    'all-routes',
    'Every Lamppost in Town',
    'Finished a Route Ride on every Route',
    500,
    (_, t) => routes.every(({ id }) => t.routesFinished.includes(id)),
  ),
  serious(
    'climb-1000',
    'Mountain Dog',
    'Climbed 1,000 m on Route Rides',
    250,
    (_, t) => t.climbMeters >= 1000,
  ),
  serious(
    'climb-everest',
    'Head in the Clouds',
    'Climbed 8,849 m on Route Rides, the height of Everest',
    1000,
    (_, t) => t.climbMeters >= 8849,
  ),
  serious(
    'beat-ghost',
    'Chasing Ghosts',
    'Beat your Ghost in a Time Trial',
    250,
    (r) => r.finished && !!r.route?.beatGhost,
  ),

  corner(
    'first-corner',
    'Turn One Hero',
    'Spilled in the first Speed Trap',
    100,
    ({ results }) => !!results[0]?.spill,
  ),
  corner('wipeout', 'Rubber Side Up', 'Wiped out', 100, had('wipeout')),
  corner('flat', 'Let the Air Out', 'Got a flat tire', 100, had('flat')),
  corner('chain-drop', 'Off the Chain', 'Dropped your chain', 100, had('chain')),
  corner('spinout', 'Dizzy Dog', 'Spun out', 100, had('spinout')),
  corner('fishtail', 'Wiggle Bottom', 'Fishtailed', 100, had('fishtail')),
  corner(
    'lucky',
    'Nine Lives',
    'Took a corner too fast and got away with it',
    100,
    (c) => lucky(c) >= 1,
  ),
  corner('lucky-3', 'Born Lucky', 'Got away with 3 corners in one Ride', 250, (c) => lucky(c) >= 3),
  corner(
    'spills-3',
    'Tarmac Taster',
    'Spilled 3 times in one Ride',
    100,
    (c) => spilled(c).length >= 3,
  ),
  corner('same-corner', 'Not Again', 'Spilled in the same corner twice in one Ride', 100, (c) => {
    if (c.targets.length === 0) return false
    const places = spilled(c).map((r) => r.index % c.targets.length)
    return new Set(places).size < places.length
  }),
  corner(
    'way-too-fast',
    'Zoomies',
    'Entered a Speed Trap 25 km/h over its target',
    100,
    ({ results, targets }) =>
      results.some((r) => r.speedKmh - targets[r.index % targets.length]! >= 25),
  ),
  corner(
    'flat-and-chain',
    'Bad Luck Club',
    'Got a flat tire and dropped your chain in one Ride',
    250,
    (c) => had('flat')(c) && had('chain')(c),
  ),
  silly('spills-50', 'Frequent Faller', 'Spilled 50 times in total', 250, (_, t) => t.spills >= 50),
  silly(
    'clean',
    'Good Boy',
    'Cleared every Speed Trap on a Ride with at least 4',
    250,
    ({ finished, corners: { results } }) =>
      finished && results.length >= 4 && results.every((r) => r.cleared && !r.lucky),
  ),
  silly(
    'spill-and-win',
    'Falling With Style',
    'Won a Race you Spilled in',
    250,
    (r) => won(r) && spilled(r.corners).length > 0,
  ),
  silly('last', 'Fashionably Late', 'Finished a Race last', 100, last),
  silly(
    'lasts-10',
    'Participation Biscuit',
    'Finished last in 10 Races',
    250,
    (_, t) => t.raceLasts >= 10,
  ),
  silly(
    'seconds-5',
    'Second Sniff',
    'Finished second in 5 Races',
    250,
    (_, t) => t.raceSeconds >= 5,
  ),
  silly(
    'close-win',
    'By a Whisker',
    'Won a Race by less than half a second',
    250,
    (r) => won(r) && r.race!.margin !== null && r.race!.margin < 0.5,
  ),
  silly(
    'close-loss',
    'Close Enough to Lick',
    'Finished less than half a second behind the winner',
    250,
    (r) => r.finished && r.race?.place === 2 && r.race.margin !== null && r.race.margin < 0.5,
  ),
  silly(
    'easy-win',
    'See You at Home',
    'Won a Race by 30 seconds or more',
    250,
    (r) => won(r) && r.race!.margin !== null && r.race!.margin >= 30,
  ),
  silly(
    'no-cards',
    'Paws Off',
    'Won a Race with Cards on, without playing one',
    250,
    (r) => won(r) && r.race!.cardsEnabled && r.race!.cardsPlayed === 0,
  ),
  silly(
    'cards-5',
    'Card-Carrying Canine',
    'Played 5 Cards in one Race',
    250,
    (r) => r.finished && (r.race?.cardsPlayed ?? 0) >= 5,
  ),
  silly(
    'laps-10',
    'Chasing Tail',
    'Rode 10 Laps in one Ride',
    250,
    (r) => r.finished && r.laps >= 10,
  ),
  silly(
    'midnight',
    'Howling at the Moon',
    'Finished a Ride between midnight and 4 am',
    100,
    (r) => r.finished && hourOf(r) < 4,
  ),
  silly(
    'dawn',
    'Who Let You Out?',
    'Finished a Ride between 4 and 6 am',
    100,
    (r) => r.finished && hourOf(r) >= 4 && hourOf(r) < 6,
  ),
  silly(
    'two-a-day',
    'Second Breakfast',
    'Finished two Rides in one day',
    100,
    (_, t) => (t.today?.rides ?? 0) >= 2,
  ),
  silly(
    '25-dec',
    'Best Gift Ever',
    'Finished a Ride on 25 December',
    100,
    (r) => r.finished && r.day.endsWith('-12-25'),
  ),
  silly(
    '1-jan',
    'New Year, Same Dog',
    'Finished a Ride on 1 January',
    100,
    (r) => r.finished && r.day.endsWith('-01-01'),
  ),
  silly(
    'friday-13',
    'Black Cat',
    'Finished a Ride on a Friday the 13th',
    100,
    (r) => r.finished && isFriday13(r.day),
  ),
]

export type AchievementId = (typeof list)[number]['id']
export type Achievement = Entry & { id: AchievementId }
export const achievements: readonly Achievement[] = list

const byId = new Map<string, Achievement>(achievements.map((a) => [a.id, a]))
export const isAchievementId = (id: unknown): id is AchievementId =>
  typeof id === 'string' && byId.has(id)
export const achievement = (id: AchievementId): Achievement => byId.get(id)!

const withItem = <T>(items: T[], item: T): T[] => (items.includes(item) ? items : [...items, item])

function addRide(t: Tally, ride: RideFacts): Tally {
  const { onTrainer, finished, race, route, training, day } = ride
  const next: Tally = {
    ...t,
    spills: t.spills + spilled(ride.corners).length,
    raceLasts: t.raceLasts + (last(ride) ? 1 : 0),
    raceSeconds: t.raceSeconds + (finished && race?.place === 2 ? 1 : 0),
    today: !finished ? t.today : { day, rides: (t.today?.day === day ? t.today.rides : 0) + 1 },
  }
  if (!onTrainer) return next
  next.seconds += ride.seconds
  next.meters += ride.meters
  if (ride.minutes >= tuning.chainQualifyingMinutes && (t.week === null || day > t.week.lastDay))
    next.week = {
      lastDay: day,
      days: t.week && mondayOf(t.week.lastDay) === mondayOf(day) ? t.week.days + 1 : 1,
    }
  if (!finished) return next
  next.rides++
  if (won(ride)) {
    next.raceWins++
    next.coursesWon = withItem(t.coursesWon, race!.course)
  }
  if (route) {
    next.climbMeters += route.climbMeters
    next.routesFinished = withItem(t.routesFinished, route.id)
  }
  if (training) {
    next.regions = withItem(t.regions, training.region)
    if (training.bossWon) next.bosses = withItem(t.bosses, training.region)
  }
  return next
}

/** Adds one Ride, and says what it unlocked. Each Achievement is only ever unlocked once. */
export function countRide(
  before: Achievements,
  ride: RideFacts,
): { achievements: Achievements; earned: AchievementId[] } {
  const tally = addRide(before.tally, ride)
  const had = new Set<string>(before.unlocked.map(({ id }) => id))
  const earned = achievements.filter((a) => !had.has(a.id) && a.check(ride, tally)).map((a) => a.id)
  return {
    achievements: {
      ...before,
      tally,
      unlocked: [...before.unlocked, ...earned.map((id) => ({ id, atMs: ride.atMs }))],
    },
    earned,
  }
}

const targetsOn = (course: string): number[] =>
  raceCourses.find(({ id }) => id === course)?.route?.traps.map((trap) => trap.targetKmh) ?? []

/** New ones the corners so far in a Ride are enough for. None until past Rides are counted, as nothing would be paid. */
export function liveAchievements(
  results: readonly TrapResult[],
  course: string,
  before: Achievements | null,
): AchievementId[] {
  if (results.length === 0 || !before) return []
  const corners = { results, targets: targetsOn(course) }
  return achievements
    .filter((a) => a.live?.(corners) && !before.unlocked.some(({ id }) => id === a.id))
    .map((a) => a.id)
}

/** When a Ride ended and where it left the rider. */
export type Moment = Pick<RideFacts, 'atMs' | 'day' | 'chain' | 'depths'>
type Metrics = Pick<RideResult, 'trainerActiveSeconds' | 'virtualDistanceMeters'>

const base = (moment: Moment, ride: Metrics) => ({
  atMs: moment.atMs,
  day: moment.day,
  chain: moment.chain,
  depths: moment.depths,
  onTrainer: ride.trainerActiveSeconds !== undefined,
  seconds: ride.trainerActiveSeconds ?? 0,
  meters: ride.trainerActiveSeconds === undefined ? 0 : (ride.virtualDistanceMeters ?? 0),
  laps: 1,
  corners: { results: [], targets: [] } as Corners,
})

export const trainingFacts = (
  ride: Omit<RideResult, 'recording'>,
  report: Pick<RideReport, 'bossWon'>,
  moment: Moment,
): RideFacts => ({
  ...base(moment, ride),
  finished: !ride.forfeited,
  minutes: ride.minutesRidden,
  training: {
    region: ride.type,
    bossWon: report.bossWon,
    allPassed: ride.records.length > 0 && ride.records.every((r) => r.passed),
    gold: ride.records.some((r) => r.grade === 'Gold'),
  },
})

/** Riders still on the road have no time, so the winner's lead over one is what is left of their road at the winner's pace. */
function marginOf({
  standings,
  place,
  laps,
  lapMeters,
}: Omit<RaceResult, 'recording'>): number | null {
  const [winner, second] = standings
  if (place > 2 || !winner || winner.seconds === null || !second) return null
  if (second.seconds !== null) return second.seconds - winner.seconds
  const meters = laps * lapMeters
  return place === 1 && meters > 0
    ? Math.max(0, meters - second.meters) * (winner.seconds / meters)
    : null
}

export const raceFacts = (race: Omit<RaceResult, 'recording'>, moment: Moment): RideFacts => ({
  ...base(moment, race),
  finished: race.finished,
  minutes: (race.warmupSeconds + race.seconds) / 60,
  laps: race.laps,
  corners: { results: race.traps ?? [], targets: targetsOn(race.track) },
  race: {
    course: race.track,
    place: race.place,
    field: race.standings.length,
    margin: marginOf(race),
    difficulty: race.difficulty ?? 0,
    cardsEnabled: race.cardsEnabled === true,
    cardsPlayed: race.cardsPlayed,
  },
})

export function routeFacts(
  { result, traps, ghostBefore }: Omit<RouteRideEnd, 'recording'>,
  moment: Moment,
): RideFacts {
  const trial = result.timeTrial
  return {
    ...base(moment, result),
    finished: trial ? trial.finished : result.finishSeconds !== null,
    minutes: result.minutesRidden,
    laps: result.laps,
    corners: { results: traps, targets: targetsOn(result.routeId) },
    route: {
      id: result.routeId,
      climbMeters: result.climbMeters,
      beatGhost:
        !!trial &&
        !!ghostBefore &&
        (result.lapTimes ?? []).some((lap) => lap < ghostBefore.seconds),
    },
  }
}

export const rampFacts = (
  ride: Omit<RampRide, 'recording'>,
  ftpBefore: number,
  moment: Moment,
): RideFacts => ({
  ...base(moment, ride),
  finished: ride.ftp !== null,
  minutes: ride.minutesRidden,
  // On the pads the watts are made up.
  ...(!ride.demo && { ramp: { beatFtp: ride.ftp !== null && ride.ftp > ftpBefore } }),
})

/** A saved Ride. The oldest ones have no summary, so they give only what the entry itself says. */
export function entryFacts(entry: RideEntry): RideFacts {
  const report: Earnings | undefined =
    entry.kind === 'ramp' ? entry.summary?.earnings : entry.summary?.report
  const depth =
    entry.kind === 'training'
      ? { [entry.rideType]: entry.summary?.report.depthAfter ?? entry.depth }
      : {}
  const moment: Moment = {
    atMs: entry.finishedAtMs,
    day: dayOf(new Date(entry.finishedAtMs)),
    chain: report?.chainAfter ?? 0,
    depths: depth,
  }
  const metrics = {
    trainerActiveSeconds: entry.trainerActiveSeconds ?? undefined,
    virtualDistanceMeters: entry.virtualDistanceMeters ?? undefined,
  }
  switch (entry.kind) {
    case 'training':
      return entry.summary
        ? trainingFacts({ ...entry.summary.ride, ...metrics }, entry, moment)
        : {
            ...base(moment, metrics),
            finished: !entry.forfeited,
            minutes: entry.minutesRidden,
            training: {
              region: entry.rideType,
              bossWon: entry.bossWon,
              allPassed: entry.challenges > 0 && entry.passes === entry.challenges,
              gold: false,
            },
          }
    case 'race':
      return entry.summary
        ? raceFacts({ ...entry.summary.race, ...metrics }, moment)
        : {
            ...base(moment, metrics),
            finished: entry.finished,
            minutes: entry.minutesRidden,
            laps: entry.laps,
            race: {
              course: entry.course,
              place: entry.place,
              field: entry.fieldSize,
              margin: null,
              difficulty: 0,
              cardsEnabled: false,
              cardsPlayed: 0,
            },
          }
    case 'route': {
      if (!entry.summary)
        return {
          ...base(moment, metrics),
          finished: entry.finishSeconds !== null,
          minutes: entry.minutesRidden,
          laps: entry.laps,
          route: { id: entry.routeId, climbMeters: 0, beatGhost: false },
        }
      const { end, layout } = entry.summary
      const facts = routeFacts({ ...end, result: { ...end.result, ...metrics } }, moment)
      // The Ghost it chased is gone, but a best lap in a Time Trial beat it.
      const beatGhost =
        !!end.result.timeTrial && !!entry.milestones?.some((m) => m.kind === 'bestLap')
      return {
        ...facts,
        corners: { ...facts.corners, targets: layout.traps.map((trap) => trap.targetKmh) },
        route: { ...facts.route!, beatGhost },
      }
    }
    case 'ramp':
      return entry.summary
        ? rampFacts({ ...entry.summary.ride, ...metrics }, entry.summary.currentFtp, moment)
        : {
            ...base(moment, metrics),
            finished: entry.ftp !== null,
            minutes: entry.minutesRidden,
            ...(entry.ftp !== null && { ramp: { beatFtp: false } }),
          }
  }
}

const amount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
const names = <T extends string>(value: unknown): T[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is T => typeof v === 'string'))] : []
const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** Reads what was saved, leaving out any part that can't be used. Null if this save is from before Achievements. */
export function restoreAchievements(saved: unknown): Achievements | null {
  if (typeof saved !== 'object' || saved === null) return null
  const { unlocked, tally, fromPast } = saved as Partial<Achievements>
  const t: Partial<Tally> = typeof tally === 'object' && tally !== null ? tally : {}
  const seen = new Set<string>()
  return {
    unlocked: (Array.isArray(unlocked) ? unlocked : []).flatMap((u) => {
      if (!isAchievementId(u?.id) || seen.has(u.id)) return []
      seen.add(u.id)
      return [{ id: u.id, atMs: amount(u.atMs) }]
    }),
    tally: {
      rides: amount(t.rides),
      seconds: amount(t.seconds),
      meters: amount(t.meters),
      climbMeters: amount(t.climbMeters),
      raceWins: amount(t.raceWins),
      raceSeconds: amount(t.raceSeconds),
      raceLasts: amount(t.raceLasts),
      spills: amount(t.spills),
      coursesWon: names(t.coursesWon),
      routesFinished: names(t.routesFinished),
      regions: names<RideType>(t.regions).filter((r) => r in rideTypes),
      bosses: names<RideType>(t.bosses).filter((r) => r in rideTypes),
      week:
        t.week && isDay(t.week.lastDay)
          ? { lastDay: t.week.lastDay, days: amount(t.week.days) }
          : null,
      today:
        t.today && isDay(t.today.day) ? { day: t.today.day, rides: amount(t.today.rides) } : null,
    },
    fromPast: amount(fromPast),
  }
}
