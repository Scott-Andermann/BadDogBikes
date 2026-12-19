import { item, starterIds, type Slot } from '../progression/catalog'
import { updateChain, type Chain } from '../progression/chain'
import { makeOffer, ranksCrossed } from '../progression/club'
import { calculateRep, type RepBreakdown, type RepInput } from '../progression/rep'
import { rigEffects, rigStats, type Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import type { ChallengeResult } from '../game/ledger'
import type { RideType } from './ridePlan'

export type Offer = { rank: number; itemIds: string[] }

export type Profile = {
  version: 1
  rep: number
  owned: string[]
  rig: Rig
  chain: Chain
  pendingOffers: Offer[]
  /** Deepest Depth reached in each Region. */
  depths: Record<RideType, number>
  rideCount: number
  /** Demo control: days added to the real date. */
  dayOffset: number
  ftp: number
  /** Rider weight, used for Route Ride physics. */
  riderKg: number
  /** Best finish time in seconds, with penalties, per route id. */
  routeBests: Record<string, number>
}

export const newProfile = (): Profile => ({
  version: 1,
  rep: 0,
  owned: [...starterIds],
  rig: { dog: 'terrier', bike: 'coral-bmx', head: null, neck: 'red-bandana', trail: null },
  chain: { length: 0, lastRideDay: null },
  pendingOffers: [],
  depths: { Threshold: 1, Endurance: 1 },
  rideCount: 0,
  dayOffset: 0,
  ftp: 250,
  riderKg: 75,
  routeBests: {},
})

export const riderKgRange = { min: 35, max: 180 } as const

export const setRiderKg = (profile: Profile, kg: number): Profile =>
  Number.isFinite(kg) ? { ...profile, riderKg: Math.min(riderKgRange.max, Math.max(riderKgRange.min, kg)) } : profile

const usableBests = (saved: unknown): Record<string, number> =>
  typeof saved === 'object' && saved !== null && !Array.isArray(saved)
    ? Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0))
    : {}

/** Reads a saved profile. Saves from before Regions had one Depth, earned in Threshold Rides. */
export function restoreProfile(saved: Partial<Profile> & { depth?: number }): Profile {
  const { depth, ...rest } = saved
  const fresh = newProfile()
  const riderKg = typeof rest.riderKg === 'number' && Number.isFinite(rest.riderKg) ? setRiderKg(fresh, rest.riderKg).riderKg : fresh.riderKg
  return {
    ...fresh,
    ...rest,
    riderKg,
    routeBests: usableBests(rest.routeBests),
    depths: { ...fresh.depths, ...(depth ? { Threshold: depth } : {}), ...rest.depths },
  }
}

export type RideResult = {
  type: RideType
  records: ChallengeResult[]
  minutesRidden: number
  forfeited: boolean
}

export type RideReport = {
  rep: RepBreakdown
  repBefore: number
  repAfter: number
  chainBefore: number
  chainAfter: number
  chainBonusEligible: boolean
  qualifying: boolean
  depthBefore: number
  depthAfter: number
  bossWon: boolean
  newOffers: Offer[]
}

type Settlement = ReturnType<typeof settle>

/** The Rep, Chain and Offers every kind of Ride shares. */
function settle(profile: Profile, ride: Pick<RepInput, 'challenges' | 'bossDepth' | 'route'> & { minutesRidden: number }, rideDay: string) {
  const perk = item(profile.rig.dog).perk
  const effects = rigEffects(rigStats(profile.rig))
  const qualifying = ride.minutesRidden >= tuning.chainQualifyingMinutes
  const chainUpdate = updateChain(profile.chain, rideDay, qualifying)
  const rep = calculateRep({
    ...ride,
    bossMultiplier: perk === 'bossRepBonus' ? 1.5 : 1,
    chainLength: chainUpdate.chain.length,
    chainBonusEligible: chainUpdate.bonusEligible,
    chainMultiplier: perk === 'chainRepDouble' ? 2 : 1,
    hustleMultiplier: effects.hustleMultiplier,
  })
  const repAfter = profile.rep + rep.total
  const rideCount = profile.rideCount + 1
  const newOffers = offersFor(profile, repAfter, rideCount)
  return { rep, repAfter, rideCount, qualifying, chainUpdate, newOffers }
}

const settled = (profile: Profile, r: Settlement): Profile => ({
  ...profile,
  rep: r.repAfter,
  chain: r.chainUpdate.chain,
  pendingOffers: [...profile.pendingOffers, ...r.newOffers],
  rideCount: r.rideCount,
})

export function applyRide(profile: Profile, ride: RideResult, rideDay: string): { profile: Profile; report: RideReport } {
  const depthBefore = profile.depths[ride.type]
  const bossWon = !ride.forfeited && ride.records.some((r) => r.isBoss && r.raceWon)
  const r = settle(profile, { challenges: ride.records, minutesRidden: ride.minutesRidden, bossDepth: bossWon ? depthBefore : null }, rideDay)
  const depthAfter = bossWon ? depthBefore + 1 : depthBefore
  return {
    profile: { ...settled(profile, r), depths: { ...profile.depths, [ride.type]: depthAfter } },
    report: {
      rep: r.rep,
      repBefore: profile.rep,
      repAfter: r.repAfter,
      chainBefore: profile.chain.length,
      chainAfter: r.chainUpdate.chain.length,
      chainBonusEligible: r.chainUpdate.bonusEligible,
      qualifying: r.qualifying,
      depthBefore,
      depthAfter,
      bossWon,
      newOffers: r.newOffers,
    },
  }
}

/** A Route Ride: no Challenges or Boss. `finishSeconds` includes penalties; null is a Forfeit. */
export type RouteResult = { routeId: string; minutesRidden: number; finishSeconds: number | null; lengthMeters: number; climbMeters: number }

export type RouteReport = {
  rep: RepBreakdown
  repBefore: number
  repAfter: number
  chainAfter: number
  chainBonusEligible: boolean
  qualifying: boolean
  newOffers: Offer[]
  previousBest: number | null
  isBest: boolean
}

export function applyRouteRide(profile: Profile, ride: RouteResult, rideDay: string): { profile: Profile; report: RouteReport } {
  const previousBest = profile.routeBests[ride.routeId] ?? null
  const finish = ride.finishSeconds
  const isBest = finish !== null && (previousBest === null || finish < previousBest)
  const route = finish !== null
    ? { km: ride.lengthMeters / 1000, climbMeters: ride.climbMeters, beatBest: isBest && previousBest !== null }
    : undefined
  const r = settle(profile, { challenges: [], minutesRidden: ride.minutesRidden, bossDepth: null, route }, rideDay)
  return {
    profile: { ...settled(profile, r), routeBests: isBest ? { ...profile.routeBests, [ride.routeId]: finish } : profile.routeBests },
    report: {
      rep: r.rep,
      repBefore: profile.rep,
      repAfter: r.repAfter,
      chainAfter: r.chainUpdate.chain.length,
      chainBonusEligible: r.chainUpdate.bonusEligible,
      qualifying: r.qualifying,
      newOffers: r.newOffers,
      previousBest,
      isBest,
    },
  }
}

function offersFor(profile: Profile, repAfter: number, seed: number): Offer[] {
  const newOffers: Offer[] = []
  for (const rank of ranksCrossed(profile.rep, repAfter)) {
    // Items already offered and still pending are held out so two Offers never show the same item.
    const reserved = [...profile.owned, ...profile.pendingOffers.flatMap((o) => o.itemIds), ...newOffers.flatMap((o) => o.itemIds)]
    const itemIds = makeOffer(rank, reserved, seed)
    if (itemIds.length > 0) newOffers.push({ rank, itemIds })
  }
  return newOffers
}

/** Demo shortcut: add Rep outside a Ride, granting Offers for any Ranks crossed. */
export function grantRep(profile: Profile, amount: number): Profile {
  const repAfter = profile.rep + amount
  const seed = profile.rideCount + 1000
  return { ...profile, rep: repAfter, pendingOffers: [...profile.pendingOffers, ...offersFor(profile, repAfter, seed)] }
}

export function pickOffer(profile: Profile, rank: number, itemId: string): Profile {
  const offer = profile.pendingOffers.find((o) => o.rank === rank)
  if (!offer || !offer.itemIds.includes(itemId)) return profile
  return {
    ...profile,
    owned: [...profile.owned, itemId],
    pendingOffers: profile.pendingOffers.filter((o) => o !== offer),
  }
}

export function equip(profile: Profile, slot: Slot, itemId: string | null): Profile {
  if (itemId === null) {
    if (slot === 'dog' || slot === 'bike') return profile
    return { ...profile, rig: { ...profile.rig, [slot]: null } }
  }
  if (!profile.owned.includes(itemId) || item(itemId).slot !== slot) return profile
  return { ...profile, rig: { ...profile.rig, [slot]: itemId } }
}
