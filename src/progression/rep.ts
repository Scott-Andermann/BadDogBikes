import type { Grade } from '../design/theme'
import { tuning } from './tuning'

export type ChallengeRecord = { grade: Grade; streak: number; bonusRep?: number; repMultiplier?: number; streakCap?: number }

export type RepInput = {
  challenges: ChallengeRecord[]
  minutesRidden: number
  ridingMultiplier?: number
  /** Depth of a Boss win in this Ride, or null. */
  bossDepth: number | null
  bossMultiplier?: number
  chainLength: number
  chainBonusEligible: boolean
  chainMultiplier?: number
  hustleMultiplier: number
  /** A finished Route Ride. `beatBest` is true only when it beat an earlier best, not on a first finish. */
  route?: { km: number; climbMeters: number; beatBest: boolean }
  /** Rep for a Race's finishing place. */
  raceRep?: number
}

export type RepBreakdown = {
  challengeRep: number
  /** Extra Challenge Rep from Upgrades picked during the Ride, and from the Dog's perk. */
  upgradeRep: number
  ridingRep: number
  bossRep: number
  chainRep: number
  /** Rep for finishing a Route Ride; 0 for every other Ride. */
  routeRep: number
  raceRep: number
  hustleRep: number
  total: number
}

export const streakMultiplier = (streak: number, cap: number = tuning.streakMultiplierCap): number =>
  Math.min(cap, 1 + tuning.streakMultiplierStep * streak)

const baseRep = (c: ChallengeRecord): number => tuning.repByGrade[c.grade] * streakMultiplier(c.streak, c.streakCap)

/** Rep for one Challenge, Upgrades included. */
export const challengeRep = (c: ChallengeRecord): number => Math.round((baseRep(c) + (c.bonusRep ?? 0)) * (c.repMultiplier ?? 1))

export function calculateRep(input: RepInput): RepBreakdown {
  const sum = (of: (c: ChallengeRecord) => number) => input.challenges.map(of).reduce((a, b) => a + b, 0)
  const gradeRep = sum((c) => Math.round(baseRep(c)))
  const upgradeRep = sum(challengeRep) - gradeRep
  const ridingRep = Math.round(input.minutesRidden * tuning.repPerMinute * (input.ridingMultiplier ?? 1))
  const bossRep = input.bossDepth === null ? 0 : Math.round(tuning.bossRepPerDepth * input.bossDepth * (input.bossMultiplier ?? 1))
  const chainRep = input.chainBonusEligible
    ? Math.round(Math.min(tuning.chainRepCap, tuning.chainRepPerDay * input.chainLength) * (input.chainMultiplier ?? 1))
    : 0
  const routeRep = input.route
    ? Math.round(input.route.km * tuning.routeRepPerKm + input.route.climbMeters * tuning.routeRepPerClimbMeter + (input.route.beatBest ? tuning.routeBestRep : 0))
    : 0
  const raceRep = input.raceRep ?? 0
  const subtotal = gradeRep + upgradeRep + ridingRep + bossRep + chainRep + routeRep + raceRep
  const total = Math.round(subtotal * input.hustleMultiplier)
  return { challengeRep: gradeRep, upgradeRep, ridingRep, bossRep, chainRep, routeRep, raceRep, hustleRep: total - subtotal, total }
}
