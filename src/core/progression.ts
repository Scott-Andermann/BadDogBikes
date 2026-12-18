import type { RunLedger } from './run-ledger'

interface RideIdentity {
  readonly rideId: string
  readonly regionId: string
  readonly depth: number
  readonly ending: 'completed' | 'forfeit'
}

export interface RunOutcome extends RideIdentity {
  readonly bossChallengeId: string
  readonly startingBones: number
  readonly ledger: RunLedger
}

export interface RideHistoryEntry extends RideIdentity {
  readonly bonesDelta: number
  readonly unlockedDepth: number | null
  readonly challenges: RunLedger['challenges']
}

export interface Progression {
  readonly bones: number
  readonly deepestByRegion: ReadonlyMap<string, number>
  readonly rideHistory: readonly RideHistoryEntry[]
}

const startingDepth = 1

export function createProgression(bones = 0): Progression {
  return { bones, deepestByRegion: new Map(), rideHistory: [] }
}

export function availableDepths(state: Progression, regionId: string): readonly number[] {
  const deepest = state.deepestByRegion.get(regionId) ?? startingDepth
  return Array.from({ length: deepest }, (_, index) => index + startingDepth)
}

export function reduceProgression(state: Progression, outcome: RunOutcome): Progression {
  const { rideId, regionId, depth, ending, bossChallengeId, startingBones, ledger } = outcome
  if (state.rideHistory.some((ride) => ride.rideId === rideId)) return state

  const deepest = state.deepestByRegion.get(regionId) ?? startingDepth
  if (!Number.isSafeInteger(depth) || depth < startingDepth || depth > deepest) return state

  const boss = ledger.challenges.find((challenge) => challenge.challengeId === bossChallengeId)
  const unlockedDepth =
    ending === 'completed' && depth === deepest && boss?.compliance.outcome === 'pass'
      ? depth + 1
      : null
  const deepestByRegion =
    unlockedDepth === null
      ? state.deepestByRegion
      : new Map(state.deepestByRegion).set(regionId, unlockedDepth)

  const bonesDelta = ledger.bones - startingBones
  return {
    bones: state.bones + bonesDelta,
    deepestByRegion,
    rideHistory: [
      ...state.rideHistory,
      { rideId, regionId, depth, ending, bonesDelta, unlockedDepth, challenges: ledger.challenges },
    ],
  }
}
