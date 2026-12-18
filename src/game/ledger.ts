import type { Grade } from '../design/theme'

const gradeOrder: Grade[] = ['Grey', 'Cyan', 'Magenta', 'Gold']
const raise = (grade: Grade): Grade => gradeOrder[Math.min(3, gradeOrder.indexOf(grade) + 1)]!

export type Outcome = { passed: boolean; raceWon: boolean; tookShortcut: boolean; isBoss: boolean }

export type ChallengeResult = {
  grade: Grade
  /** Streak after this Challenge resolved. */
  streak: number
  passed: boolean
  raceWon: boolean
  isBoss: boolean
  shieldUsed: boolean
  bumped: boolean
}

export type Ledger = {
  streak: number
  shieldsLeft: number
  firstPassBump: boolean
  records: ChallengeResult[]
}

export const newLedger = (opts: { shields: number; firstPassBump?: boolean }): Ledger =>
  ({ streak: 0, shieldsLeft: opts.shields, firstPassBump: opts.firstPassBump ?? false, records: [] })

/** `luck.roll` is a uniform 0–1 draw; the Pass is raised one Grade when roll < chance. */
export function resolveChallenge(ledger: Ledger, outcome: Outcome, luck: { roll: number; chance: number }): Ledger {
  const raceWon = outcome.passed && outcome.raceWon

  if (!outcome.passed) {
    const shieldUsed = ledger.shieldsLeft > 0 && ledger.streak > 0
    const streak = shieldUsed ? ledger.streak : 0
    const record: ChallengeResult = { grade: 'Grey', streak, passed: false, raceWon, isBoss: outcome.isBoss, shieldUsed, bumped: false }
    return { ...ledger, streak, shieldsLeft: ledger.shieldsLeft - (shieldUsed ? 1 : 0), records: [...ledger.records, record] }
  }

  const streak = ledger.streak + 1
  let grade: Grade =
    (outcome.isBoss && raceWon) || streak >= 5 ? 'Gold'
    : streak >= 3 || (outcome.tookShortcut && raceWon) ? 'Magenta'
    : 'Cyan'
  const usePerk = ledger.firstPassBump
  const bumped = grade !== 'Gold' && (usePerk || luck.roll < luck.chance)
  if (bumped) grade = raise(grade)
  const record: ChallengeResult = { grade, streak, passed: true, raceWon, isBoss: outcome.isBoss, shieldUsed: false, bumped }
  return { ...ledger, streak, firstPassBump: false, records: [...ledger.records, record] }
}
