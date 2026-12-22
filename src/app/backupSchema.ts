// What a backup file may hold. Each parser builds new values from the fields the app knows, so a file can never bring in anything else.
import { ftpLimits } from '../game/rampTest'
import { item, type Slot } from '../progression/catalog'
import { tuning } from '../progression/tuning'
import { array, boolean, check, day, integer, Invalid, literal, nullable, number, object, oneOf, optional, record, type Parse } from './backupParse'
import { riderKgRange, type Offer, type Profile } from './profile'
import type { RideEntry } from './rideHistory'
import type { RideType } from './ridePlan'

/** An id the catalog has, for this slot. The catalog throws on any other, so a profile holding one would crash the app. */
const itemFor = (slot: Slot): Parse<string> => (value, path) => {
  try {
    if (typeof value === 'string' && item(value).slot === slot) return value
  } catch {
    // Not in the catalog.
  }
  throw new Invalid(path, `an item for the ${slot} slot`)
}
const anyItem: Parse<string> = (value, path) => {
  try {
    if (typeof value === 'string') { item(value); return value }
  } catch {
    // Not in the catalog.
  }
  throw new Invalid(path, 'an item in the catalog')
}

const regions: RideType[] = ['Threshold', 'Endurance', 'VO2 Max']
const count = integer(0, 1_000_000_000)

const offer: Parse<Offer> = object({
  rank: integer(1, 1000),
  itemIds: array(anyItem, 12),
  bonus: optional(oneOf('depth', 'ftpTest')),
})

const chain = object({
  length: integer(0, 100_000),
  lastRideDay: nullable(day),
  week: nullable(object({ monday: day, rides: integer(0, 7), goal: integer(tuning.chainGoal.min, tuning.chainGoal.max) })),
})

const unique = (ids: string[]) => new Set(ids).size === ids.length

export const parseProfile: Parse<Profile> = object({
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
  depths: object(Object.fromEntries(regions.map((region) => [region, integer(1, 1_000_000)])) as Record<RideType, Parse<number>>),
  rideCount: count,
  dayOffset: integer(-36_500, 36_500),
  ftp: number(ftpLimits.min, ftpLimits.max),
  ftpSource: nullable(oneOf('entered', 'estimated', 'tested')),
  ftpTested: boolean,
  riderKg: number(riderKgRange.min, riderKgRange.max),
  voiceCards: boolean,
  trapSounds: boolean,
  trapVolume: check(number(0, 1), (volume) => volume > 0, 'above 0 and up to 1'),
  lapTimeDisplay: oneOf('all', 'personalBest', 'off'),
  routeBests: record(check(number(0, 10_000_000), (seconds) => seconds > 0, 'above 0'), 200, 120),
})

export const parseEntry: Parse<RideEntry> = (_value, path) => { throw new Invalid(path, 'not supported yet') }
