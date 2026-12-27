import type { RideRecording } from '../core/ride-fit'
import { item, starterIds, type Perk, type Slot } from '../progression/catalog'
import {
  changeChainGoal,
  currentChain,
  emptyChain,
  meetGoal,
  restoreChain,
  updateChain,
  validChainGoal,
  type Chain,
} from '../progression/chain'
import { makeOffer, rankForRep, ranksCrossed } from '../progression/club'
import { calculateRep, type RepBreakdown, type RepInput } from '../progression/rep'
import type { Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import type { ChallengeResult } from '../game/ledger'
import { validFtp } from '../game/rampTest'
import type { RaceTrackId } from '../race/protocol'
import { riddenMeters, routeById } from '../race/routes'
import { clampDifficulty, difficultyTuning } from '../racing/difficulty'
import type { TrapResult } from '../route/speedTraps'
import {
  freshAchievements,
  restoreAchievements,
  type AchievementId,
  type Achievements,
} from './achievements'
import type { LapTimeDisplay } from './lapTimeBanner'
import type { RideType } from './ridePlan'

/** `bonus` says what earned an Offer that no Club Rank granted; `rank` is then the rider's Rank at the time. */
export type Offer = { rank: number; itemIds: string[]; bonus?: 'depth' | 'ftpTest' }

/** Where the rider's FTP came from; null until they set one on first launch. */
export type FtpSource = 'entered' | 'estimated' | 'tested'

export type Profile = {
  version: 1
  rep: number
  owned: string[]
  rig: Rig
  chain: Chain
  /** Ride days a week that keep the Chain. */
  chainGoal: number
  pendingOffers: Offer[]
  /** Depth in each Region since the last finished Ramp Test. */
  depths: Record<RideType, number>
  rideCount: number
  /** Demo control: days added to the real date. */
  dayOffset: number
  ftp: number
  ftpSource: FtpSource | null
  /** Has finished a Ramp Test, whatever FTP they ride with now. */
  ftpTested: boolean
  riderKg: number
  /** How strong the NPCs in a Race are, from 1 to 10. */
  raceDifficulty: number
  /** Play cards in a Race by voice. */
  voiceCards: boolean
  trapSounds: boolean
  /** How loud the Speed Trap sounds are, above 0 and up to 1. */
  trapVolume: number
  /** Show the Speed Trap countdown on screen. The red road surface is always there. */
  brakePrompts: boolean
  /** On a trainer, the brake waits until the rider eases off. */
  brakeOnEase: boolean
  lapTimeDisplay: LapTimeDisplay
  /** Best finish time in seconds, by `routeBestKey`. */
  routeBests: Record<string, number>
  /** Null until the Rides saved before Achievements have been counted. */
  achievements: Achievements | null
}

const freshDepths = (): Record<RideType, number> => ({ Threshold: 1, Endurance: 1, 'VO2 Max': 1 })

export const newProfile = (): Profile => ({
  version: 1,
  rep: 0,
  owned: [...starterIds],
  rig: {
    dog: 'terrier',
    move: 'alley-backflip',
    bike: 'coral-bmx',
    head: null,
    neck: 'red-bandana',
    trail: null,
  },
  chain: emptyChain,
  chainGoal: tuning.chainGoal.initial,
  pendingOffers: [],
  depths: freshDepths(),
  rideCount: 0,
  dayOffset: 0,
  ftp: 250,
  ftpSource: null,
  ftpTested: false,
  riderKg: 75,
  raceDifficulty: difficultyTuning.initial,
  voiceCards: false,
  trapSounds: true,
  trapVolume: 0.7,
  brakePrompts: false,
  brakeOnEase: false,
  lapTimeDisplay: 'all',
  routeBests: {},
  achievements: freshAchievements(),
})

export type BrakeSettings = Pick<Profile, 'brakePrompts' | 'brakeOnEase'>
export type TrapSoundSettings = Pick<Profile, 'trapSounds' | 'trapVolume'>

export const ftpNote = ({
  ftpTested,
  ftpSource,
}: Pick<Profile, 'ftpTested' | 'ftpSource'>): string =>
  ftpSource === 'tested'
    ? 'From your FTP Test'
    : `${ftpSource === 'estimated' ? 'Estimated from weight' : 'Entered by hand'}${ftpTested ? '' : ', not tested yet'}`

export const riderKgRange = { min: 35, max: 180 } as const

export const setRiderKg = (profile: Profile, kg: number): Profile =>
  Number.isFinite(kg)
    ? { ...profile, riderKg: Math.min(riderKgRange.max, Math.max(riderKgRange.min, kg)) }
    : profile

const usableBests = (saved: unknown): Record<string, number> =>
  typeof saved === 'object' && saved !== null && !Array.isArray(saved)
    ? Object.fromEntries(
        Object.entries(saved).filter(
          ([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        ),
      )
    : {}

/** Before moves were unlocked on their own, each Dog brought one, and Dogs were what riders unlocked. */
const moveOfDog: Record<string, string> = {
  terrier: 'alley-backflip',
  greyhound: 'ghost-sprint',
  corgi: 'biscuit-hop',
  dachshund: 'sausage-roll',
  pug: 'snort-rocket',
  husky: 'moon-howl',
  'border-collie': 'round-up',
  dalmatian: 'spot-spin',
  bulldog: 'wrecking-ball',
  shiba: 'side-eye',
  whippet: 'lightning-dash',
  'saint-bernard': 'avalanche',
}
const asMove = (id: string): string => moveOfDog[id] ?? id

/** Reads a saved profile. Saves from before Regions had one Depth, earned in Threshold Rides; later ones lack newer Regions. */
export function restoreProfile(
  saved: Partial<Omit<Profile, 'depths'>> & { depth?: number; depths?: Partial<Profile['depths']> },
): Profile {
  const { depth, ...rest } = saved
  const fresh = newProfile()
  const riderKg =
    typeof rest.riderKg === 'number' && Number.isFinite(rest.riderKg)
      ? setRiderKg(fresh, rest.riderKg).riderKg
      : fresh.riderKg
  const rig = { ...fresh.rig, ...rest.rig }
  const before = rest.rig !== undefined && rest.rig.move === undefined
  if (before) rig.move = asMove(rig.dog)
  const owned = rest.owned ?? []
  return {
    ...fresh,
    ...rest,
    rig,
    owned: [
      ...new Set([
        ...fresh.owned,
        ...owned,
        ...(before ? owned.filter((id) => moveOfDog[id]).map(asMove) : []),
      ]),
    ],
    pendingOffers: (rest.pendingOffers ?? []).map((o) => ({
      ...o,
      itemIds: o.itemIds.map(asMove),
    })),
    riderKg,
    raceDifficulty: clampDifficulty(rest.raceDifficulty),
    chain: rest.chain ? restoreChain(rest.chain) : fresh.chain,
    chainGoal: validChainGoal(rest.chainGoal) ? rest.chainGoal : fresh.chainGoal,
    ftpTested: rest.ftpTested === true || rest.ftpSource === 'tested',
    trapSounds: rest.trapSounds !== false,
    trapVolume:
      typeof rest.trapVolume === 'number' && rest.trapVolume > 0 && rest.trapVolume <= 1
        ? rest.trapVolume
        : fresh.trapVolume,
    brakePrompts: rest.brakePrompts === true,
    brakeOnEase: rest.brakeOnEase === true,
    lapTimeDisplay:
      rest.lapTimeDisplay === 'personalBest' || rest.lapTimeDisplay === 'off'
        ? rest.lapTimeDisplay
        : fresh.lapTimeDisplay,
    routeBests: usableBests(rest.routeBests),
    achievements: restoreAchievements(rest.achievements),
    depths: { ...fresh.depths, ...(depth ? { Threshold: depth } : {}), ...rest.depths },
  }
}

/** Avalanche earns more for the minutes themselves. */
export const ridingMultiplier = (perk?: Perk): number =>
  perk === 'ridingRepBonus' ? tuning.ridingRepPerk : 1

type TrainerRideMetrics = {
  trainerActiveSeconds?: number
  trainerDistanceMeters?: number
  virtualDistanceMeters?: number
}

export type RideResult = TrainerRideMetrics & {
  type: RideType
  records: ChallengeResult[]
  /** `BuiltRide.repScale` of the Ride. */
  repScale: number
  minutesRidden: number
  forfeited: boolean
  /** For the FIT file only; never saved with the Profile. */
  recording?: RideRecording
}

/** A finished Ramp Test. `ftp` is the measured value, or null if the rider never finished a minute. */
export type RampRide = TrainerRideMetrics & {
  minutesRidden: number
  ftp: number | null
  bestMinuteWatts: number | null
  /** Ridden without a trainer: the watts are made up, so they never count as the rider's own. */
  demo?: boolean
  /** For the FIT file only. */
  recording?: RideRecording
}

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
  /** This Ride is the one that reached the week's Chain goal. */
  chainGoalMet?: boolean
  /** What this Ride unlocked. Their Rep is in `rep`. */
  achievements?: AchievementId[]
}
export type RideReport = Earnings & { depthBefore: number; depthAfter: number; bossWon: boolean }

function earn(
  profile: Profile,
  ride: {
    records: ChallengeResult[]
    repScale?: number
    minutesRidden: number
    bossDepth: number | null
    qualifying: boolean
    route?: RepInput['route']
    raceRep?: number
  },
  rideDay: string,
): { profile: Profile; earnings: Earnings } {
  const perk = item(profile.rig.move).perk
  const chainUpdate = updateChain(profile.chain, rideDay, ride.qualifying, profile.chainGoal)

  const rep = calculateRep({
    challenges: ride.records,
    repScale: ride.repScale,
    minutesRidden: ride.minutesRidden,
    ridingMultiplier: ridingMultiplier(perk),
    bossDepth: ride.bossDepth,
    bossMultiplier: perk === 'bossRepBonus' ? 1.5 : 1,
    chainLength: chainUpdate.chain.length,
    chainBonusEligible: chainUpdate.bonusEligible,
    chainMultiplier: perk === 'chainRepDouble' ? 2 : 1,
    route: ride.route,
    raceRep: ride.raceRep,
  })

  const repAfter = profile.rep + rep.total
  const goal = ride.qualifying
    ? meetGoal(profile.chain, chainUpdate.chain, rideDay, profile.chainGoal)
    : { chain: chainUpdate.chain, met: false }
  const chainGoalMet = goal.met
  const rideCount = profile.rideCount + 1
  const newOffers = offersFor(profile, repAfter, rideCount)

  return {
    profile: {
      ...profile,
      rep: repAfter,
      chain: goal.chain,
      pendingOffers: [...profile.pendingOffers, ...newOffers],
      rideCount,
    },
    earnings: {
      rep,
      repBefore: profile.rep,
      repAfter,
      chainBefore: currentChain(profile.chain, rideDay),
      chainAfter: currentChain(chainUpdate.chain, rideDay),
      chainBonusEligible: chainUpdate.bonusEligible,
      qualifying: ride.qualifying,
      newOffers,
      ...(chainGoalMet && { chainGoalMet }),
    },
  }
}

export function applyRide(
  profile: Profile,
  ride: RideResult,
  rideDay: string,
): { profile: Profile; report: RideReport } {
  const depthBefore = profile.depths[ride.type]
  const bossWon = !ride.forfeited && ride.records.some((r) => r.isBoss && r.raceWon)
  const { profile: next, earnings } = earn(
    profile,
    {
      records: ride.records,
      repScale: ride.repScale,
      minutesRidden: ride.minutesRidden,
      bossDepth: bossWon ? depthBefore : null,
      qualifying: ride.minutesRidden >= tuning.chainQualifyingMinutes,
    },
    rideDay,
  )
  const depthAfter = bossWon ? depthBefore + 1 : depthBefore
  const deeper = { ...next, depths: { ...next.depths, [ride.type]: depthAfter } }
  const rewarded =
    depthBefore < tuning.depthGoal && depthAfter >= tuning.depthGoal
      ? grantBonus(deeper, earnings, 'depth')
      : { profile: deeper, earnings }
  return {
    profile: rewarded.profile,
    report: { ...rewarded.earnings, depthBefore, depthAfter, bossWon },
  }
}

/** Every Region is at the goal Depth: time to measure FTP again. */
export const ftpTestDue = (profile: Profile): boolean =>
  Object.values(profile.depths).every((depth) => depth >= tuning.depthGoal)

/** Adds the Offer for a Depth goal (gear), or for the FTP test that follows all of them (a signature move, while any are left). */
function grantBonus(
  profile: Profile,
  earnings: Earnings,
  bonus: 'depth' | 'ftpTest',
): { profile: Profile; earnings: Earnings } {
  const rank = rankForRep(profile.rep)
  const reserved = [...profile.owned, ...profile.pendingOffers.flatMap((o) => o.itemIds)]
  const itemIds = makeOffer(rank, reserved, profile.rideCount + 2000, bonus === 'ftpTest')
  if (itemIds.length === 0) return { profile, earnings }
  const offer: Offer = { rank, itemIds, bonus }
  return {
    profile: { ...profile, pendingOffers: [...profile.pendingOffers, offer] },
    earnings: { ...earnings, newOffers: [...earnings.newOffers, offer] },
  }
}

/** Every lap count has its own best. One lap keeps the plain id, which is also how bests were saved before laps. */
export const routeBestKey = (routeId: string, laps: number): string =>
  laps > 1 ? `${routeId}@${laps}` : routeId

/** A Route Ride's distance and climb add up all its laps. A null finish time means a Forfeit. */
export type RouteResult = TrainerRideMetrics & {
  lapTimes?: number[]
  routeId: string
  laps: number
  minutesRidden: number
  finishSeconds: number | null
  lengthMeters: number
  climbMeters: number
  timeTrial?: TimeTrialResult
  runUpSeconds?: number
}

/** Only a Time Trial has one. The records are as they stood when it ended. */
export type TimeTrialResult = { finished: boolean; bestLapSeconds: number | null; attempts: number }

export type RouteReport = Earnings & { previousBest: number | null; isBest: boolean }

export function applyRouteRide(
  profile: Profile,
  ride: RouteResult,
  rideDay: string,
): { profile: Profile; report: RouteReport } {
  const bestKey = routeBestKey(ride.routeId, ride.laps)
  const previousBest = ride.timeTrial ? null : (profile.routeBests[bestKey] ?? null)
  const finish = ride.finishSeconds
  const isBest = finish !== null && (previousBest === null || finish < previousBest)
  const route =
    ride.timeTrial?.finished || finish !== null
      ? {
          km: riddenMeters(routeById(ride.routeId), ride.lengthMeters) / 1000,
          climbMeters: ride.climbMeters,
          beatBest: isBest && previousBest !== null,
        }
      : undefined
  const { profile: next, earnings } = earn(
    profile,
    {
      records: [],
      minutesRidden: ride.minutesRidden,
      bossDepth: null,
      qualifying: ride.minutesRidden >= tuning.chainQualifyingMinutes,
      route,
    },
    rideDay,
  )
  return {
    profile: isBest ? { ...next, routeBests: { ...next.routeBests, [bestKey]: finish } } : next,
    report: { ...earnings, previousBest, isBest },
  }
}

export type RaceResult = TrainerRideMetrics & {
  track: RaceTrackId
  laps: number
  lapMeters: number
  lapTimes?: readonly number[]
  /** False if the rider quit before the finish line. */
  finished: boolean
  place: number
  seconds: number
  /** Ridden alone before the start. Not part of the Race's time. */
  warmupSeconds: number
  cardsEnabled?: boolean
  cardsPlayed: number
  /** The level raced. Races saved before levels have none. */
  difficulty?: number
  /** In finishing order. `seconds` is null for riders still on the road. */
  standings: {
    name: string
    you: boolean
    seconds: number | null
    meters: number
    /** Only on Races saved before Spills, and part of `seconds`. */ penaltySeconds?: number
  }[]
  /** Only a Race on a trainer has one. For the FIT file only; never saved with the Profile. */
  recording?: RideRecording
  /** How each Speed Trap went. Races saved before Achievements have none. */
  traps?: TrapResult[]
}

/** A Race pays for the minutes ridden and, at the finish, for the place. Depth is untouched. */
export function applyRace(
  profile: Profile,
  race: RaceResult,
  rideDay: string,
): { profile: Profile; report: Earnings } {
  const raceMinutes = race.seconds / 60
  const minutesRidden = race.warmupSeconds / 60 + raceMinutes
  const finishRep =
    raceMinutes *
    (tuning.challengeRepPerMinute + tuning.bossRepPerDepth / tuning.raceRepBenchmarkMinutes)
  const placeMultiplier =
    tuning.racePlaceMultiplier[Math.min(race.place, tuning.racePlaceMultiplier.length) - 1] ?? 0
  const levelsUp = Math.max(0, clampDifficulty(race.difficulty) - difficultyTuning.initial)
  const levelMultiplier = 1 + levelsUp * tuning.raceRepPerDifficultyStep
  const { profile: next, earnings } = earn(
    profile,
    {
      records: [],
      minutesRidden,
      bossDepth: null,
      qualifying: minutesRidden >= tuning.chainQualifyingMinutes,
      raceRep: race.finished ? Math.round(finishRep * placeMultiplier * levelMultiplier) : 0,
    },
    rideDay,
  )
  return { profile: next, report: earnings }
}

/** Earns Rep and Chain for a Ramp Test. A finished one resets every Depth, since the Plans now start from a fresh FTP; a demo only earns its minutes. FTP stays as it was until the rider accepts the new one (`setFtp`). */
export function applyRampTest(
  profile: Profile,
  ride: RampRide,
  rideDay: string,
): { profile: Profile; earnings: Earnings } {
  // A finished Ramp Test keeps the Chain however short it was.
  const finished = !ride.demo && ride.ftp !== null && validFtp(ride.ftp)
  const qualifying = finished || ride.minutesRidden >= tuning.chainQualifyingMinutes
  const earned = earn(
    profile,
    { records: [], minutesRidden: ride.minutesRidden, bossDepth: null, qualifying },
    rideDay,
  )
  if (!finished) return earned
  const reset = { ...earned.profile, ftpTested: true, depths: freshDepths() }
  return ftpTestDue(profile)
    ? grantBonus(reset, earned.earnings, 'ftpTest')
    : { profile: reset, earnings: earned.earnings }
}

export const setChainGoal = (profile: Profile, goal: number, today: string): Profile =>
  validChainGoal(goal)
    ? { ...profile, chainGoal: goal, chain: changeChainGoal(profile.chain, goal, today) }
    : profile

export const setFtp = (profile: Profile, ftp: number, ftpSource: FtpSource): Profile =>
  validFtp(ftp) ? { ...profile, ftp: Math.round(ftp), ftpSource } : profile

function offersFor(profile: Profile, repAfter: number, seed: number): Offer[] {
  const newOffers: Offer[] = []
  for (const rank of ranksCrossed(profile.rep, repAfter)) {
    // Items already offered and still pending are held out so two Offers never show the same item.
    const reserved = [
      ...profile.owned,
      ...profile.pendingOffers.flatMap((o) => o.itemIds),
      ...newOffers.flatMap((o) => o.itemIds),
    ]
    const itemIds = makeOffer(rank, reserved, seed)
    if (itemIds.length > 0) newOffers.push({ rank, itemIds })
  }
  return newOffers
}

/** Demo shortcut: add Rep outside a Ride, granting Offers for any Ranks crossed. */
export function grantRep(profile: Profile, amount: number): Profile {
  const repAfter = profile.rep + amount
  const seed = profile.rideCount + 1000
  return {
    ...profile,
    rep: repAfter,
    pendingOffers: [...profile.pendingOffers, ...offersFor(profile, repAfter, seed)],
  }
}

/** No item is ever in two pending Offers, so the item alone names its Offer. */
export function pickOffer(profile: Profile, itemId: string): Profile {
  const offer = profile.pendingOffers.find((o) => o.itemIds.includes(itemId))
  if (!offer) return profile
  return {
    ...profile,
    owned: [...profile.owned, itemId],
    pendingOffers: profile.pendingOffers.filter((o) => o !== offer),
  }
}

export function equip(profile: Profile, slot: Slot, itemId: string | null): Profile {
  if (itemId === null) {
    if (slot === 'dog' || slot === 'move' || slot === 'bike') return profile
    return { ...profile, rig: { ...profile.rig, [slot]: null } }
  }
  if (!profile.owned.includes(itemId) || item(itemId).slot !== slot) return profile
  return { ...profile, rig: { ...profile.rig, [slot]: itemId } }
}
