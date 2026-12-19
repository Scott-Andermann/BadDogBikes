import { tuning } from './tuning'

/** Days are local calendar dates as YYYY-MM-DD. */
export type Chain = { length: number; lastRideDay: string | null }

const dayNumber = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number)
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000)
}
const dayString = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10)
export const addDays = (day: string, days: number): string => dayString(dayNumber(day) + days)

/** A gap this many days or longer between Rides breaks the Chain. */
const breakingGap = tuning.chainRestDaysAllowed + 2

export function updateChain(chain: Chain, rideDay: string, qualifying: boolean): { chain: Chain; bonusEligible: boolean } {
  if (!qualifying) return { chain, bonusEligible: false }
  if (chain.lastRideDay === null) return { chain: { length: 1, lastRideDay: rideDay }, bonusEligible: true }
  const gap = dayNumber(rideDay) - dayNumber(chain.lastRideDay)
  if (gap <= 0) return { chain, bonusEligible: false }
  const length = gap >= breakingGap ? 1 : chain.length + 1
  return { chain: { length, lastRideDay: rideDay }, bonusEligible: true }
}

export function currentChain(chain: Chain, today: string): number {
  if (chain.lastRideDay === null) return 0
  return dayNumber(today) - dayNumber(chain.lastRideDay) >= breakingGap ? 0 : chain.length
}

/** The last day a qualifying Ride keeps the Chain alive. */
export function chainBreaksAfter(chain: Chain): string | null {
  return chain.lastRideDay === null ? null : addDays(chain.lastRideDay, breakingGap - 1)
}
