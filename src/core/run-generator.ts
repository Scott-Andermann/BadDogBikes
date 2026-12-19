import type { LevelType, Plan } from './plan'
import { REGIONS, RIVALS, RUN_MAP_TUNING } from './run-generator-tuning'

export { REGIONS, RIVALS }

export type Region = LevelType
export type RewardType = (typeof RUN_MAP_TUNING.rewardTypes)[number]
export type Rival = (typeof RIVALS)[number]
export type RegionBoss = (typeof REGIONS)[Region]['boss']
export type RecoveryStop =
  | { readonly kind: 'shop' }
  | { readonly kind: 'event'; readonly eventId: (typeof RUN_MAP_TUNING.events)[number] }

export type MapBranch = {
  readonly rewardType: RewardType
  readonly stop?: RecoveryStop
}

export type RivalBranch = MapBranch & { readonly rival: Rival }

export type MapNode =
  | {
      readonly kind: 'rival'
      readonly phaseIndex: number
      readonly branches: readonly RivalBranch[]
    }
  | {
      readonly kind: 'boss'
      readonly phaseIndex: number
      readonly boss: RegionBoss
      readonly difficulty: number
      readonly branches: readonly MapBranch[]
    }

export type RunMap = {
  readonly region: Region
  readonly depth: number
  readonly nodes: readonly MapNode[]
}

export type RunMapInput = {
  readonly plan: Plan
  readonly region: Region
  readonly depth: number
  readonly seed: string | number
}

function seededRandom(key: string): () => number {
  // FNV-1a over UTF-16 code units, then advance and mix a 32-bit state for each draw.
  let state = 2166136261
  for (let index = 0; index < key.length; index += 1) {
    state = Math.imul(state ^ key.charCodeAt(index), 16777619)
  }

  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000
  }
}

export function generateRunMap({ plan, region, depth, seed }: RunMapInput): RunMap {
  if (!Number.isSafeInteger(depth) || depth < 1) {
    throw new RangeError('Depth must be a positive integer')
  }

  const challengeIndices = plan.phases.flatMap((phase, index) =>
    phase.kind === 'challenge' ? [index] : [],
  )
  if (challengeIndices.length === 0) {
    throw new RangeError('A Run Map requires at least one Challenge')
  }

  const random = seededRandom(JSON.stringify([region, depth, seed]))
  const drawIndex = (size: number) => Math.floor(random() * size)
  const tuning = RUN_MAP_TUNING

  const nodes = challengeIndices.map((phaseIndex, index): MapNode => {
    const hasRecovery = plan.phases[phaseIndex - 1]?.kind === 'recovery'
    const rewardOffset = drawIndex(tuning.rewardTypes.length)
    const branches = Array.from(
      { length: hasRecovery ? tuning.recoveryBranchCount : 1 },
      (_, branchIndex): MapBranch => {
        const rewardType =
          tuning.rewardTypes[(rewardOffset + branchIndex) % tuning.rewardTypes.length]!
        const roll = hasRecovery ? random() : 1
        if (roll < tuning.shopChance) {
          return { rewardType, stop: { kind: 'shop' } }
        }
        if (roll < tuning.shopChance + tuning.eventChance) {
          const eventId = tuning.events[drawIndex(tuning.events.length)]!
          return { rewardType, stop: { kind: 'event', eventId } }
        }
        return { rewardType }
      },
    )

    if (index === challengeIndices.length - 1) {
      const { base, perDepth, cap } = tuning.bossDifficulty
      return {
        kind: 'boss',
        phaseIndex,
        boss: REGIONS[region].boss,
        difficulty: Math.min(base + (depth - 1) * perDepth, cap),
        branches,
      }
    }

    const availableRivals = [...RIVALS]
    return {
      kind: 'rival',
      phaseIndex,
      branches: branches.map((branch) => {
        const [rival] = availableRivals.splice(drawIndex(availableRivals.length), 1)
        return { ...branch, rival: rival! }
      }),
    }
  })

  return { region, depth, nodes }
}
