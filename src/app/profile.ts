import { item, starterIds, type Slot } from '../progression/catalog'
import { updateChain, type Chain } from '../progression/chain'
import { makeOffer, ranksCrossed } from '../progression/club'
import { calculateRep, type RepBreakdown } from '../progression/rep'
import { rigEffects, rigStats, type Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import type { ChallengeResult } from '../game/ledger'
import type { TrackId } from '../race/layouts'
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
})

/** Reads a saved profile. Saves from before Regions had one Depth, earned in Threshold Rides. */
export function restoreProfile(saved: Partial<Profile> & { depth?: number }): Profile {
  const { depth, ...rest } = saved
  const fresh = newProfile()
  return { ...fresh, ...rest, depths: { ...fresh.depths, ...(depth ? { Threshold: depth } : {}), ...rest.depths } }
}

export type RideResult = {
  type: RideType
  records: ChallengeResult[]
  minutesRidden: number
  forfeited: boolean
}

export type RepReport = {
  rep: RepBreakdown
  repBefore: number
  repAfter: number
  chainBefore: number
  chainAfter: number
  chainBonusEligible: boolean
  qualifying: boolean
  newOffers: Offer[]
}

export type RideReport = RepReport & {
  depthBefore: number
  depthAfter: number
  bossWon: boolean
}

export function applyRide(profile: Profile, ride: RideResult, rideDay: string): { profile: Profile; report: RideReport } {
  const perk = item(profile.rig.dog).perk
  const effects = rigEffects(rigStats(profile.rig))
  const depthBefore = profile.depths[ride.type]
  const bossWon = !ride.forfeited && ride.records.some((r) => r.isBoss && r.raceWon)
  const qualifying = ride.minutesRidden >= tuning.chainQualifyingMinutes
  const chainUpdate = updateChain(profile.chain, rideDay, qualifying)

  const rep = calculateRep({
    challenges: ride.records,
    minutesRidden: ride.minutesRidden,
    bossDepth: bossWon ? depthBefore : null,
    bossMultiplier: perk === 'bossRepBonus' ? 1.5 : 1,
    chainLength: chainUpdate.chain.length,
    chainBonusEligible: chainUpdate.bonusEligible,
    chainMultiplier: perk === 'chainRepDouble' ? 2 : 1,
    hustleMultiplier: effects.hustleMultiplier,
  })

  const depthAfter = bossWon ? depthBefore + 1 : depthBefore
  const earned = earnRep(profile, rep, chainUpdate, qualifying)
  return {
    profile: { ...earned.profile, depths: { ...profile.depths, [ride.type]: depthAfter } },
    report: { ...earned.report, depthBefore, depthAfter, bossWon },
  }
}

export type RaceResult = {
  track: TrackId
  laps: number
  /** False if the rider quit before the finish line. */
  finished: boolean
  place: number
  seconds: number
  cardsPlayed: number
  /** In finishing order. `seconds` is null for riders still on the road. */
  standings: { name: string; you: boolean; seconds: number | null; meters: number }[]
}

/** A Race pays for the minutes ridden and, at the finish, for the place. Depth is untouched. */
export function applyRace(profile: Profile, race: RaceResult, rideDay: string): { profile: Profile; report: RepReport } {
  const minutes = race.seconds / 60
  const qualifying = minutes >= tuning.chainQualifyingMinutes
  const chainUpdate = updateChain(profile.chain, rideDay, qualifying)
  const rep = calculateRep({
    challenges: [],
    minutesRidden: minutes,
    bossDepth: null,
    raceRep: race.finished ? tuning.raceRepPerLap[race.place - 1]! * race.laps : 0,
    chainLength: chainUpdate.chain.length,
    chainBonusEligible: chainUpdate.bonusEligible,
    chainMultiplier: item(profile.rig.dog).perk === 'chainRepDouble' ? 2 : 1,
    hustleMultiplier: rigEffects(rigStats(profile.rig)).hustleMultiplier,
  })
  return earnRep(profile, rep, chainUpdate, qualifying)
}

/** Banks a finished Ride's Rep, Chain and any new Offers. */
function earnRep(profile: Profile, rep: RepBreakdown, chainUpdate: ReturnType<typeof updateChain>, qualifying: boolean): { profile: Profile; report: RepReport } {
  const repAfter = profile.rep + rep.total
  const rideCount = profile.rideCount + 1
  const newOffers = offersFor(profile, repAfter, rideCount)
  return {
    profile: { ...profile, rep: repAfter, chain: chainUpdate.chain, pendingOffers: [...profile.pendingOffers, ...newOffers], rideCount },
    report: {
      rep, repBefore: profile.rep, repAfter, chainBefore: profile.chain.length, chainAfter: chainUpdate.chain.length,
      chainBonusEligible: chainUpdate.bonusEligible, qualifying, newOffers,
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
