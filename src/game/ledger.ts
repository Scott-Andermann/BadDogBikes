import type { Grade } from '../design/theme'
import type { Perk } from '../progression/catalog'
import { tuning } from '../progression/tuning'
import { streakGrade } from '../progression/rep'
import { scoreBonus, upgrade, type ScoreBonus, type UpgradeId } from './upgrades'

const gradeOrder: Grade[] = ['Grey', 'Cyan', 'Magenta', 'Gold']
const raise = (grade: Grade): Grade => gradeOrder[Math.min(3, gradeOrder.indexOf(grade) + 1)]!

export type Outcome = { passed: boolean; raceWon: boolean; tookShortcut: boolean; isBoss: boolean; shortcutsTaken?: number; comeback?: boolean }

export type ChallengeResult = {
  grade: Grade
  /** A won Boss race shows Gold but pays its Streak's Grade: Boss Rep is the prize, the same in every Region. */
  paidGrade?: Grade
  /** Streak after this Challenge resolved. */
  streak: number
  passed: boolean
  raceWon: boolean
  isBoss: boolean
  shieldUsed: boolean
  bumped: boolean
  /** Highest Streak multiplier this Dog can reach. */
  streakCap?: number
} & ScoreBonus

export type Ledger = {
  streak: number
  shieldsLeft: number
  /** Passes still to be raised one Grade. */
  passBumps: number
  streakCap: number
  /** Multiplies all Rep from a lost Challenge. */
  lossMultiplier: number
  /** Upgrade cards shown in each Recovery. */
  offerSize: number
  /** Upgrade Offers that can still be swapped for new cards this Run. */
  redrawsLeft: number
  upgrades: UpgradeId[]
  records: ChallengeResult[]
}

/** A Run's starting state. `shields` come from Grit; the Dog's perk adds the rest. */
export const newLedger = ({ shields, perk }: { shields: number; perk?: Perk }): Ledger => ({
  streak: 0,
  shieldsLeft: shields + (perk === 'extraShield' ? 1 : 0),
  passBumps: perk === 'firstPassBump' ? 1 : 0,
  streakCap: perk === 'streakCapRaised' ? tuning.streakMultiplierCapRaised : tuning.streakMultiplierCap,
  lossMultiplier: perk === 'lossRepDouble' ? tuning.lossRepPerk : 1,
  offerSize: perk === 'fourthUpgrade' ? 4 : 3,
  redrawsLeft: perk === 'upgradeRedraw' ? 1 : 0,
  upgrades: [],
  records: [],
})

/** Adds an Upgrade for the rest of the Run. */
export const pickUpgrade = (ledger: Ledger, id: UpgradeId): Ledger => ({
  ...ledger,
  upgrades: [...ledger.upgrades, id],
  shieldsLeft: ledger.shieldsLeft + (id === 'streak-keeper' ? 1 : 0),
  passBumps: ledger.passBumps + (id === 'polish' ? 1 : 0),
})

export type Bonus = { id: UpgradeId; text: string }

/** Every bonus still working for the rider: copies added up, used one-time bonuses left out, the Rig's saves included. */
export function activeBonuses(ledger: Ledger): Bonus[] {
  const copies = new Map<UpgradeId, number>()
  for (const id of ledger.upgrades) copies.set(id, (copies.get(id) ?? 0) + 1)
  copies.set('streak-keeper', ledger.shieldsLeft)
  copies.set('polish', ledger.passBumps)
  return [...copies].filter(([, n]) => n > 0).map(([id, n]) => ({ id, text: upgrade(id).text(n) }))
}

/** `luck.roll` is a uniform 0–1 draw; the Pass is raised one Grade when roll < chance. */
export function resolveChallenge(ledger: Ledger, outcome: Outcome, luck: { roll: number; chance: number }): Ledger {
  const raceWon = outcome.passed && outcome.raceWon
  const bonus = (streak: number) => scoreBonus(ledger.upgrades, {
    passed: outcome.passed, raceWon, streak, shortcutsTaken: outcome.shortcutsTaken ?? 0, comeback: outcome.comeback ?? false,
  })

  if (!outcome.passed) {
    const shieldUsed = ledger.shieldsLeft > 0 && ledger.streak > 0
    const streak = shieldUsed ? ledger.streak : 0
    const extra = bonus(streak)
    const record: ChallengeResult = {
      grade: 'Grey', streak, passed: false, raceWon, isBoss: outcome.isBoss, shieldUsed, bumped: false, streakCap: ledger.streakCap,
      bonusRep: extra.bonusRep, repMultiplier: extra.repMultiplier * ledger.lossMultiplier,
    }
    return { ...ledger, streak, shieldsLeft: ledger.shieldsLeft - (shieldUsed ? 1 : 0), records: [...ledger.records, record] }
  }

  const streak = ledger.streak + 1
  const bossWon = outcome.isBoss && raceWon
  const fromStreak = streakGrade(streak)
  const earned: Grade = fromStreak === 'Cyan' && outcome.tookShortcut && raceWon ? 'Magenta' : fromStreak
  let grade: Grade = bossWon ? 'Gold' : earned
  const usePerk = ledger.passBumps > 0
  const bumped = grade !== 'Gold' && (usePerk || luck.roll < luck.chance)
  if (bumped) grade = raise(grade)
  const record: ChallengeResult = { grade, streak, passed: true, raceWon, isBoss: outcome.isBoss, shieldUsed: false, bumped, streakCap: ledger.streakCap, ...(bossWon ? { paidGrade: earned } : {}), ...bonus(streak) }
  return { ...ledger, streak, passBumps: ledger.passBumps - (bumped && usePerk ? 1 : 0), records: [...ledger.records, record] }
}
