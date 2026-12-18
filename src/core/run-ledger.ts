import type { ComplianceResult } from './compliance'

export type RewardGrade = 'grey' | 'cyan' | 'magenta' | 'gold'

export const runLedgerBalance = {
  rewardBones: { grey: 2, cyan: 6, magenta: 12, gold: 16 },
  magentaStreak: 3,
  goldStreak: 5,
  shopPrices: { standard: 8, premium: 14 },
} as const

export interface ChallengeResult {
  readonly type: 'challenge-result'
  readonly challengeId: string
  readonly compliance: ComplianceResult
  readonly isBoss?: boolean
  readonly surge?: 'activated' | 'completed-with-effort'
}

export interface ChallengeRecord {
  readonly challengeId: string
  readonly compliance: ComplianceResult
  readonly surgeWin: boolean
  readonly reward: { readonly grade: RewardGrade; readonly bones: number } | null
}

export type RecoveryOffer = {
  readonly id: string
  readonly eligible: boolean
  readonly risk: boolean
} & (
  | { readonly kind: 'choice'; readonly upgradeId?: string }
  | {
      readonly kind: 'shop'
      readonly upgradeId: string
      readonly priceTier: keyof typeof runLedgerBalance.shopPrices
    }
)

export type RunLedgerEvent =
  | ChallengeResult
  | {
      readonly type: 'open-recovery'
      readonly recoveryId: string
      readonly offers: readonly RecoveryOffer[]
    }
  | { readonly type: 'pick-recovery'; readonly recoveryId: string; readonly offerId: string }
  | { readonly type: 'recovery-timeout'; readonly recoveryId: string }

interface Recovery {
  readonly recoveryId: string
  readonly offers: readonly RecoveryOffer[]
}

interface RecoveryResolution {
  readonly recoveryId: string
  readonly offerId: string | null
  readonly method: 'manual' | 'timeout'
}

export interface RunLedger {
  readonly bones: number
  readonly streak: number
  readonly challenges: readonly ChallengeRecord[]
  readonly upgrades: readonly string[]
  readonly pickCounts: ReadonlyMap<string, number>
  readonly recovery: Recovery | null
  readonly recoveryHistory: readonly RecoveryResolution[]
}

export function createRunLedger(
  bones = 0,
  pickCounts: ReadonlyMap<string, number> = new Map(),
): RunLedger {
  return {
    bones,
    streak: 0,
    challenges: [],
    upgrades: [],
    pickCounts: new Map(pickCounts),
    recovery: null,
    recoveryHistory: [],
  }
}

export function reduceRunLedger(state: RunLedger, event: RunLedgerEvent): RunLedger {
  if (event.type === 'challenge-result') return recordChallenge(state, event)

  const { recoveryId } = event
  if (event.type === 'open-recovery') {
    if (state.recovery || state.recoveryHistory.some((entry) => entry.recoveryId === recoveryId)) {
      return state
    }
    return { ...state, recovery: { recoveryId, offers: event.offers } }
  }

  if (state.recovery?.recoveryId !== recoveryId) return state

  const eligible = state.recovery.offers.filter(
    (offer) =>
      offer.eligible &&
      (offer.upgradeId === undefined || !state.upgrades.includes(offer.upgradeId)) &&
      priceOf(offer) <= state.bones,
  )
  if (event.type === 'recovery-timeout') {
    const autoPick = mostPickedSafeOffer(eligible, state.pickCounts)
    return resolveRecovery(state, recoveryId, autoPick, 'timeout')
  }

  const pick = eligible.find((offer) => offer.id === event.offerId)
  if (!pick) return state

  const pickCounts = new Map(state.pickCounts)
  pickCounts.set(pick.id, (pickCounts.get(pick.id) ?? 0) + 1)
  return resolveRecovery({ ...state, pickCounts }, recoveryId, pick, 'manual')
}

function mostPickedSafeOffer(
  offers: readonly RecoveryOffer[],
  pickCounts: ReadonlyMap<string, number>,
): RecoveryOffer | undefined {
  let selected: RecoveryOffer | undefined
  let bestCount = -1
  for (const offer of offers) {
    if (offer.risk || offer.kind === 'shop') continue

    const count = pickCounts.get(offer.id) ?? 0
    if (count > bestCount) {
      selected = offer
      bestCount = count
    }
  }
  return selected
}

function priceOf(offer: RecoveryOffer): number {
  return offer.kind === 'shop' ? runLedgerBalance.shopPrices[offer.priceTier] : 0
}

function resolveRecovery(
  state: RunLedger,
  recoveryId: string,
  offer: RecoveryOffer | undefined,
  method: RecoveryResolution['method'],
): RunLedger {
  return {
    ...state,
    bones: state.bones - (offer ? priceOf(offer) : 0),
    upgrades:
      offer?.upgradeId === undefined ? state.upgrades : [...state.upgrades, offer.upgradeId],
    recovery: null,
    recoveryHistory: [...state.recoveryHistory, { recoveryId, offerId: offer?.id ?? null, method }],
  }
}

function recordChallenge(state: RunLedger, event: ChallengeResult): RunLedger {
  const { challengeId, compliance } = event
  if (state.challenges.some((challenge) => challenge.challengeId === challengeId)) {
    return state
  }

  const passed = compliance.outcome === 'pass'
  const streak = passed ? state.streak + 1 : 0
  const surgeWin = passed && event.surge === 'completed-with-effort'
  const grade = rewardGrade(passed, streak, surgeWin, event.isBoss === true)
  const reward =
    compliance.outcome === 'unscored' ? null : { grade, bones: runLedgerBalance.rewardBones[grade] }

  return {
    ...state,
    streak,
    bones: state.bones + (reward?.bones ?? 0),
    challenges: [...state.challenges, { challengeId, compliance, surgeWin, reward }],
  }
}

function rewardGrade(
  passed: boolean,
  streak: number,
  surgeWin: boolean,
  isBoss: boolean,
): RewardGrade {
  if (!passed) return 'grey'
  if (isBoss || streak >= runLedgerBalance.goldStreak) return 'gold'
  if (surgeWin || streak >= runLedgerBalance.magentaStreak) return 'magenta'
  return 'cyan'
}
