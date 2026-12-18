import { createProgression, reduceProgression } from '../core/progression'
import type { Progression, RunOutcome } from '../core/progression'

export interface ProgressionRecord {
  read(): Promise<string | null>
  // Replace the entire durable record. A rejected write must leave the prior record intact.
  replace(value: string): Promise<void>
}

export interface SavedProgression extends Progression {
  readonly pickCounts: ReadonlyMap<string, number>
}

interface StoredProgression extends Omit<SavedProgression, 'deepestByRegion' | 'pickCounts'> {
  version: 1
  deepestByRegion: [string, number][]
  pickCounts: [string, number][]
}

// Use one store instance as the writer for each durable record.
export function createProgressionStore(record: ProgressionRecord) {
  let pending = Promise.resolve()

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation)
    pending = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  async function read(): Promise<SavedProgression> {
    const raw = await record.read()
    if (raw === null) return { ...createProgression(), pickCounts: new Map() }

    const saved: unknown = JSON.parse(raw)
    if (!isObject(saved) || saved.version !== 1) {
      throw new Error('Unsupported progression record version')
    }
    if (!isStoredProgression(saved)) throw new Error('Invalid progression record')
    return {
      bones: saved.bones,
      deepestByRegion: new Map(saved.deepestByRegion),
      rideHistory: saved.rideHistory,
      pickCounts: new Map(saved.pickCounts),
    }
  }

  return {
    load: () => enqueue(read),
    applyOutcome: (outcome: RunOutcome) =>
      enqueue(async () => {
        const saved = await read()
        const progression = reduceProgression(saved, outcome)
        if (progression === saved) return saved

        // Count this Ride's manual picks even if its ledger started from an older snapshot.
        const pickCounts = new Map(saved.pickCounts)
        for (const { method, offerId } of outcome.ledger.recoveryHistory) {
          if (method === 'manual' && offerId !== null) {
            pickCounts.set(offerId, (pickCounts.get(offerId) ?? 0) + 1)
          }
        }

        const next: StoredProgression = {
          ...progression,
          version: 1,
          deepestByRegion: [...progression.deepestByRegion],
          pickCounts: [...pickCounts],
        }
        if (!isStoredProgression(next)) throw new Error('Invalid progression record')
        await record.replace(JSON.stringify(next))
        return { ...progression, pickCounts }
      }),
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInteger(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
}

function isMapEntries(value: unknown, minimum: number): value is [string, number][] {
  if (!Array.isArray(value)) return false
  const keys = new Set<string>()
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) return false
    const [key, count] = entry
    if (typeof key !== 'string' || keys.has(key) || !isInteger(count, minimum)) return false
    keys.add(key)
  }
  return true
}

function isChallenge(value: unknown): boolean {
  if (
    !isObject(value) ||
    typeof value.challengeId !== 'string' ||
    typeof value.surgeWin !== 'boolean' ||
    !isObject(value.compliance)
  )
    return false

  const { outcome, compliance } = value.compliance
  if (outcome === 'unscored') return compliance === null && value.reward === null
  if (outcome !== 'pass' && outcome !== 'loss') return false

  const reward = value.reward
  return (
    typeof compliance === 'number' &&
    compliance >= 0 &&
    compliance <= 1 &&
    isObject(reward) &&
    isInteger(reward.bones, 0) &&
    (reward.grade === 'grey' ||
      reward.grade === 'cyan' ||
      reward.grade === 'magenta' ||
      reward.grade === 'gold')
  )
}

function isRide(value: unknown): value is Progression['rideHistory'][number] {
  return (
    isObject(value) &&
    typeof value.rideId === 'string' &&
    typeof value.regionId === 'string' &&
    isInteger(value.depth, 1) &&
    (value.ending === 'completed' || value.ending === 'forfeit') &&
    Number.isSafeInteger(value.bonesDelta) &&
    (value.unlockedDepth === null ||
      (value.ending === 'completed' &&
        isInteger(value.unlockedDepth, 2) &&
        value.unlockedDepth === value.depth + 1)) &&
    Array.isArray(value.challenges) &&
    value.challenges.every(isChallenge)
  )
}

function isStoredProgression(value: unknown): value is StoredProgression {
  return (
    isObject(value) &&
    value.version === 1 &&
    Number.isSafeInteger(value.bones) &&
    isMapEntries(value.deepestByRegion, 1) &&
    isMapEntries(value.pickCounts, 0) &&
    Array.isArray(value.rideHistory) &&
    value.rideHistory.every(isRide) &&
    new Set(value.rideHistory.map(({ rideId }) => rideId)).size === value.rideHistory.length
  )
}
