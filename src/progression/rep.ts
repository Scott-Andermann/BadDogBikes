import type { Grade } from '../design/theme'
import { tuning } from './tuning'

export type ChallengeRecord = { grade: Grade; streak: number }

export type RepInput = {
  challenges: ChallengeRecord[]
  minutesRidden: number
  /** Depth of a Boss win in this Ride, or null. */
  bossDepth: number | null
  bossMultiplier?: number
  chainLength: number
  chainBonusEligible: boolean
  chainMultiplier?: number
  hustleMultiplier: number
}

export type RepBreakdown = {
  challengeRep: number
  ridingRep: number
  bossRep: number
  chainRep: number
  hustleRep: number
  total: number
}

export const streakMultiplier = (streak: number): number =>
  Math.min(tuning.streakMultiplierCap, 1 + tuning.streakMultiplierStep * streak)

export function calculateRep(input: RepInput): RepBreakdown {
  const challengeRep = input.challenges
    .map((c) => Math.round(tuning.repByGrade[c.grade] * streakMultiplier(c.streak)))
    .reduce((a, b) => a + b, 0)
  const ridingRep = Math.round(input.minutesRidden * tuning.repPerMinute)
  const bossRep = input.bossDepth === null ? 0 : Math.round(tuning.bossRepPerDepth * input.bossDepth * (input.bossMultiplier ?? 1))
  const chainRep = input.chainBonusEligible
    ? Math.round(Math.min(tuning.chainRepCap, tuning.chainRepPerDay * input.chainLength) * (input.chainMultiplier ?? 1))
    : 0
  const subtotal = challengeRep + ridingRep + bossRep + chainRep
  const total = Math.round(subtotal * input.hustleMultiplier)
  return { challengeRep, ridingRep, bossRep, chainRep, hustleRep: total - subtotal, total }
}
