import type { RideRecording } from '../core/ride-fit'
import { item, starterIds, type Perk, type Slot } from '../progression/catalog'
import { updateChain, type Chain } from '../progression/chain'
import { makeOffer, ranksCrossed } from '../progression/club'
import { calculateRep, type RepBreakdown, type RepInput } from '../progression/rep'
import { rigEffects, rigStats, type Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import type { ChallengeResult } from '../game/ledger'
import { validFtp } from '../game/rampTest'
import type { RaceTrackId } from '../race/protocol'
import type { RideType } from './ridePlan'

export type Offer = { rank: number; itemIds: string[] }

/** Where the rider's FTP came from; null until they set one on first launch. */
export type FtpSource = 'entered' | 'estimated' | 'tested'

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
  ftpSource: FtpSource | null
  /** Has finished a Ramp Test, whatever FTP they ride with now. */
  ftpTested: boolean
  riderKg: number
  /** Play cards in a Race by voice. */
  voiceCards: boolean
  /** Best finish time in seconds, by `routeBestKey`. */
  routeBests: Record<string, number>
}

export const newProfile = (): Profile => ({
  version: 1,
  rep: 0,
  owned: [...starterIds],
  rig: { dog: 'terrier', bike: 'coral-bmx', head: null, neck: 'red-bandana', trail: null },
  chain: { length: 0, lastRideDay: null },
  pendingOffers: [],
  depths: { Threshold: 1, Endurance: 1, 'VO2 Max': 1 },
  rideCount: 0,
  dayOffset: 0,
  ftp: 250,
  ftpSource: null,
  ftpTested: false,
  riderKg: 75,
  voiceCards: false,
  routeBests: {},
})

export const ftpNote = ({ ftpTested, ftpSource }: Pick<Profile, 'ftpTested' | 'ftpSource'>): string =>
  ftpSource === 'tested' ? 'From your FTP Test' : `${ftpSource === 'estimated' ? 'Estimated from weight' : 'Entered by hand'}${ftpTested ? '' : ', not tested yet'}`

export const riderKgRange = { min: 35, max: 180 } as const

export const setRiderKg = (profile: Profile, kg: number): Profile =>
  Number.isFinite(kg) ? { ...profile, riderKg: Math.min(riderKgRange.max, Math.max(riderKgRange.min, kg)) } : profile

const usableBests = (saved: unknown): Record<string, number> =>
  typeof saved === 'object' && saved !== null && !Array.isArray(saved)
    ? Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0))
    : {}

/** Reads a saved profile. Saves from before Regions had one Depth, earned in Threshold Rides; later ones lack newer Regions. */
export function restoreProfile(saved: Partial<Omit<Profile, 'depths'>> & { depth?: number; depths?: Partial<Profile['depths']> }): Profile {
  const { depth, ...rest } = saved
  const fresh = newProfile()
  const riderKg = typeof rest.riderKg === 'number' && Number.isFinite(rest.riderKg)
    ? setRiderKg(fresh, rest.riderKg).riderKg
    : fresh.riderKg
  return {
    ...fresh,
    ...rest,
    riderKg,
    ftpTested: rest.ftpTested === true || rest.ftpSource === 'tested',
    routeBests: usableBests(rest.routeBests),
    depths: { ...fresh.depths, ...(depth ? { Threshold: depth } : {}), ...rest.depths },
  }
}

/** The Saint Bernard earns more for the minutes themselves. */
export const ridingMultiplier = (perk?: Perk): number => (perk === 'ridingRepBonus' ? tuning.ridingRepPerk : 1)

export type RideResult = {
  type: RideType
  records: ChallengeResult[]
  minutesRidden: number
  forfeited: boolean
  /** For the FIT file only; never saved with the Profile. */
  recording?: RideRecording
}

/** A finished Ramp Test. `ftp` is the measured value, or null if the rider never finished a minute. */
export type RampRide = { minutesRidden: number; ftp: number | null; bestMinuteWatts: number | null }

/** What any Ride earns: Rep, Chain and Offers. */
export type Earnings = {
  rep: RepBreakdown
  repBefore: number
  repAfter: number
  chainBefore: number
  chainAfter: number
  chainBonusEligible: boolean
  qualifying: boolean
  newOffers: Offer[]
}
export type RideReport = Earnings & { depthBefore: number; depthAfter: number; bossWon: boolean }

function earn(
  profile: Profile,
  ride: { records: ChallengeResult[]; minutesRidden: number; bossDepth: number | null; qualifying: boolean; route?: RepInput['route']; raceRep?: number },
  rideDay: string,
): { profile: Profile; earnings: Earnings } {
  const perk = item(profile.rig.dog).perk
  const effects = rigEffects(rigStats(profile.rig))
  const chainUpdate = updateChain(profile.chain, rideDay, ride.qualifying)

  const rep = calculateRep({
    challenges: ride.records,
    minutesRidden: ride.minutesRidden,
    ridingMultiplier: ridingMultiplier(perk),
    bossDepth: ride.bossDepth,
    bossMultiplier: perk === 'bossRepBonus' ? 1.5 : 1,
    chainLength: chainUpdate.chain.length,
    chainBonusEligible: chainUpdate.bonusEligible,
    chainMultiplier: perk === 'chainRepDouble' ? 2 : 1,
    hustleMultiplier: effects.hustleMultiplier,
    route: ride.route,
    raceRep: ride.raceRep,
  })

  const repAfter = profile.rep + rep.total
  const rideCount = profile.rideCount + 1
  const newOffers = offersFor(profile, repAfter, rideCount)

  return {
    profile: {
      ...profile,
      rep: repAfter,
      chain: chainUpdate.chain,
      pendingOffers: [...profile.pendingOffers, ...newOffers],
      rideCount,
    },
    earnings: {
      rep,
      repBefore: profile.rep,
      repAfter,
      chainBefore: profile.chain.length,
      chainAfter: chainUpdate.chain.length,
      chainBonusEligible: chainUpdate.bonusEligible,
      qualifying: ride.qualifying,
      newOffers,
    },
  }
}

export function applyRide(profile: Profile, ride: RideResult, rideDay: string): { profile: Profile; report: RideReport } {
  const depthBefore = profile.depths[ride.type]
  const bossWon = !ride.forfeited && ride.records.some((r) => r.isBoss && r.raceWon)
  const { profile: next, earnings } = earn(profile, {
    records: ride.records,
    minutesRidden: ride.minutesRidden,
    bossDepth: bossWon ? depthBefore : null,
    qualifying: ride.minutesRidden >= tuning.chainQualifyingMinutes,
  }, rideDay)
  const depthAfter = bossWon ? depthBefore + 1 : depthBefore
  return {
    profile: { ...next, depths: { ...next.depths, [ride.type]: depthAfter } },
    report: { ...earnings, depthBefore, depthAfter, bossWon },
  }
}

/** Every lap count has its own best. One lap keeps the plain id, which is also how bests were saved before laps. */
export const routeBestKey = (routeId: string, laps: number): string => (laps > 1 ? `${routeId}@${laps}` : routeId)

/** A Route Ride: no Challenges or Boss. Distance and climb are totals over the laps. `finishSeconds` includes penalties; null is a Forfeit. */
export type RouteResult = { routeId: string; laps: number; minutesRidden: number; finishSeconds: number | null; lengthMeters: number; climbMeters: number }

export type RouteReport = Earnings & { previousBest: number | null; isBest: boolean }

export function applyRouteRide(profile: Profile, ride: RouteResult, rideDay: string): { profile: Profile; report: RouteReport } {
  const bestKey = routeBestKey(ride.routeId, ride.laps)
  const previousBest = profile.routeBests[bestKey] ?? null
  const finish = ride.finishSeconds
  const isBest = finish !== null && (previousBest === null || finish < previousBest)
  const route = finish !== null
    ? { km: ride.lengthMeters / 1000, climbMeters: ride.climbMeters, beatBest: isBest && previousBest !== null }
    : undefined
  const { profile: next, earnings } = earn(profile, {
    records: [],
    minutesRidden: ride.minutesRidden,
    bossDepth: null,
    qualifying: ride.minutesRidden >= tuning.chainQualifyingMinutes,
    route,
  }, rideDay)
  return {
    profile: isBest ? { ...next, routeBests: { ...next.routeBests, [bestKey]: finish } } : next,
    report: { ...earnings, previousBest, isBest },
  }
}

export type RaceResult = {
  track: RaceTrackId
  laps: number
  lapMeters: number
  /** False if the rider quit before the finish line. */
  finished: boolean
  place: number
  seconds: number
  /** Ridden alone before the start. Not part of the Race's time. */
  warmupSeconds: number
  cardsPlayed: number
  /** In finishing order. `seconds` includes Time Penalties, and is null for riders still on the road. */
  standings: { name: string; you: boolean; seconds: number | null; penaltySeconds: number; meters: number }[]
}

/** A Race pays for the minutes ridden and, at the finish, for the place. Depth is untouched. */
export function applyRace(profile: Profile, race: RaceResult, rideDay: string): { profile: Profile; report: Earnings } {
  const minutesRidden = (race.warmupSeconds + race.seconds) / 60
  const { profile: next, earnings } = earn(profile, {
    records: [], minutesRidden, bossDepth: null, qualifying: minutesRidden >= tuning.chainQualifyingMinutes,
    raceRep: race.finished ? Math.round(tuning.raceRepPerLap[race.place - 1]! * race.laps * Math.min(1, race.lapMeters / tuning.raceLapMeters)) : 0,
  }, rideDay)
  return { profile: next, report: earnings }
}

/** Earns Rep and Chain for a Ramp Test. FTP stays as it was until the rider accepts the new one (`setFtp`). */
export function applyRampTest(profile: Profile, ride: RampRide, rideDay: string): { profile: Profile; earnings: Earnings } {
  // A finished Ramp Test keeps the Chain however short it was.
  const qualifying = ride.ftp !== null || ride.minutesRidden >= tuning.chainQualifyingMinutes
  const tested = { ...profile, ftpTested: profile.ftpTested || ride.ftp !== null }
  return earn(tested, { records: [], minutesRidden: ride.minutesRidden, bossDepth: null, qualifying }, rideDay)
}

export const setFtp = (profile: Profile, ftp: number, ftpSource: FtpSource): Profile =>
  validFtp(ftp) ? { ...profile, ftp: Math.round(ftp), ftpSource } : profile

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
