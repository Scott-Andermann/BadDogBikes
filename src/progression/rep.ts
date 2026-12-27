import type { Grade } from '../design/theme'
import { tuning } from './tuning'

/** `paidGrade` is set when Rep follows a different Grade from the one shown. */
export type ChallengeRecord = {
  grade: Grade
  paidGrade?: Grade
  streak: number
  bonusRep?: number
  repMultiplier?: number
  streakCap?: number
}

export type RepInput = {
  challenges: ChallengeRecord[]
  /** From `rideRepScale`; 1 when there are no Challenges to even out. */
  repScale?: number
  minutesRidden: number
  ridingMultiplier?: number
  /** Depth of a Boss win in this Ride, or null. */
  bossDepth: number | null
  bossMultiplier?: number
  chainLength: number
  chainBonusEligible: boolean
  chainMultiplier?: number
  /** A finished Route Ride. `beatBest` is true only when it beat an earlier best, not on a first finish. */
  route?: { km: number; climbMeters: number; beatBest: boolean }
  /** Rep for a Race's finishing place. */
  raceRep?: number
}

export type RepBreakdown = {
  challengeRep: number
  /** Extra Challenge Rep from Upgrades picked during the Ride, and from the signature move's perk. */
  upgradeRep: number
  ridingRep: number
  bossRep: number
  chainRep: number
  /** Rep for finishing a Route Ride; 0 for every other Ride. */
  routeRep: number
  raceRep: number
  /** Rep for the Achievements a Ride unlocked, added after the rest. */
  achievementRep?: number
  total: number
}

export const streakMultiplier = (
  streak: number,
  cap: number = tuning.streakMultiplierCap,
): number => Math.min(cap, 1 + tuning.streakMultiplierStep * streak)

const baseRep = (c: ChallengeRecord): number =>
  tuning.repByGrade[c.paidGrade ?? c.grade] * streakMultiplier(c.streak, c.streakCap)

/** The Grade a Pass earns from its Streak alone. */
export const streakGrade = (streak: number): Grade =>
  streak >= 5 ? 'Gold' : streak >= 3 ? 'Magenta' : 'Cyan'

/**
 * Evens out Challenge Rep between Regions. A VO2 Max Ride has twice the Challenges of a Threshold Ride, so its
 * Streak climbs further; this makes a Ride with every Challenge passed pay the same for the same minutes.
 */
export function rideRepScale(challengeCount: number, minutes: number): number {
  const allPassed = Array.from({ length: challengeCount }, (_, i) =>
    baseRep({ grade: streakGrade(i + 1), streak: i + 1 }),
  ).reduce((a, b) => a + b, 0)
  return allPassed === 0 ? 1 : (minutes * tuning.challengeRepPerMinute) / allPassed
}

const fullRep = (c: ChallengeRecord): number =>
  (baseRep(c) + (c.bonusRep ?? 0)) * (c.repMultiplier ?? 1)

/** Rep for one Challenge, Upgrades included. */
export const challengeRep = (c: ChallengeRecord, repScale = 1): number =>
  Math.round(fullRep(c) * repScale)

export function calculateRep(input: RepInput): RepBreakdown {
  const sum = (of: (c: ChallengeRecord) => number) =>
    Math.round(input.challenges.map(of).reduce((a, b) => a + b, 0) * (input.repScale ?? 1))
  const gradeRep = sum(baseRep)
  const upgradeRep = sum(fullRep) - gradeRep
  const ridingRep = Math.round(
    input.minutesRidden * tuning.repPerMinute * (input.ridingMultiplier ?? 1),
  )
  const bossRep =
    input.bossDepth === null
      ? 0
      : Math.round(tuning.bossRepPerDepth * input.bossDepth * (input.bossMultiplier ?? 1))
  const chainRep = input.chainBonusEligible
    ? Math.round(
        Math.min(tuning.chainRepCap, tuning.chainRepPerDay * input.chainLength) *
          (input.chainMultiplier ?? 1),
      )
    : 0
  const routeRep = input.route
    ? Math.round(
        input.route.km * tuning.routeRepPerKm +
          input.route.climbMeters * tuning.routeRepPerClimbMeter +
          (input.route.beatBest ? tuning.routeBestRep : 0),
      )
    : 0
  const raceRep = input.raceRep ?? 0
  const total = gradeRep + upgradeRep + ridingRep + bossRep + chainRep + routeRep + raceRep
  return {
    challengeRep: gradeRep,
    upgradeRep,
    ridingRep,
    bossRep,
    chainRep,
    routeRep,
    raceRep,
    total,
  }
}
