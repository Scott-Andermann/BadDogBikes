import { tuning } from './tuning'

/**
 * The last week with a qualifying Ride. `goal` is the fewest ride days that keep the Chain through it. `target` is the
 * rider's goal for it, which the free first week of a Chain has too, and `met` says that reaching it has been marked.
 * A week saved before the app noted these has neither.
 */
export type ChainWeek = {
  monday: string
  rides: number
  goal: number
  target?: number
  met?: boolean
}

/** Days are local calendar dates as YYYY-MM-DD. `length` counts ride days; weeks run Monday to Sunday. */
export type Chain = { length: number; lastRideDay: string | null; week: ChainWeek | null }

/** The date in local time, as 2026-12-25. */
export function dayOf(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const dayNumber = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number)
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000)
}
const dayString = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10)
// Day 0, 1970-01-01, was a Thursday.
const mondayNumber = (day: string): number => dayNumber(day) - ((dayNumber(day) + 3) % 7)
export const mondayOf = (day: string): string => dayString(mondayNumber(day))

export const emptyChain: Chain = { length: 0, lastRideDay: null, week: null }

/** A Chain saved before weekly goals keeps its length, and its last week counts as met. */
export const restoreChain = (saved: {
  length: number
  lastRideDay: string | null
  week?: ChainWeek | null
}): Chain => ({
  ...saved,
  week:
    saved.week ??
    (saved.lastRideDay === null
      ? null
      : { monday: mondayOf(saved.lastRideDay), rides: 1, goal: 1 }),
})

/** The Chain's length on a day: 0 once a whole week has ended short of its goal. */
export function currentChain(chain: Chain, today: string): number {
  if (chain.week === null) return 0
  const weeksSince = (mondayNumber(today) - dayNumber(chain.week.monday)) / 7
  if (weeksSince <= 0) return chain.length
  return weeksSince === 1 && chain.week.rides >= chain.week.goal ? chain.length : 0
}

export function updateChain(
  chain: Chain,
  rideDay: string,
  qualifying: boolean,
  goal: number,
): { chain: Chain; bonusEligible: boolean } {
  if (!qualifying) return { chain, bonusEligible: false }
  if (chain.lastRideDay !== null && dayNumber(rideDay) <= dayNumber(chain.lastRideDay))
    return { chain, bonusEligible: false }
  const kept = currentChain(chain, rideDay)
  const monday = mondayOf(rideDay)
  const week: ChainWeek =
    kept === 0
      ? { monday, rides: 1, goal: 1, target: goal } // A Chain can start on any day, so its first week is always met.
      : chain.week!.monday === monday
        ? { ...chain.week!, rides: chain.week!.rides + 1 }
        : { monday, rides: 1, goal, target: goal }
  return { chain: { length: kept + 1, lastRideDay: rideDay, week }, bonusEligible: true }
}

/** Lowering the goal helps this week at once; raising it counts from the next week. Past weeks keep theirs. */
export function changeChainGoal(chain: Chain, goal: number, today: string): Chain {
  const { week } = chain
  if (week?.monday !== mondayOf(today)) return chain
  return {
    ...chain,
    week: {
      ...week,
      goal: Math.min(week.goal, goal),
      ...(week.target !== undefined && { target: Math.min(week.target, goal) }),
    },
  }
}

export const ridesThisWeek = (chain: Chain, today: string): number =>
  chain.week?.monday === mondayOf(today) ? chain.week.rides : 0

/**
 * Whether the qualifying Ride that turned `before` into `after` is the one to mark the week's goal as met: once a week,
 * however the goal is changed. `goal` is the rider's setting, for a week saved without its own.
 */
export function meetGoal(
  before: Chain,
  after: Chain,
  rideDay: string,
  goal: number,
): { chain: Chain; met: boolean } {
  const { week } = after
  if (week?.monday !== mondayOf(rideDay) || week.met) return { chain: after, met: false }
  const met =
    week.target === undefined
      ? ridesThisWeek(before, rideDay) < goal && week.rides >= goal
      : week.rides >= week.target
  return { chain: met ? { ...after, week: { ...week, met } } : after, met }
}

export const validChainGoal = (goal: unknown): goal is number =>
  Number.isInteger(goal) &&
  (goal as number) >= tuning.chainGoal.min &&
  (goal as number) <= tuning.chainGoal.max
