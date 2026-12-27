import { catalog, gearSlots, type Item, type Slot } from './catalog'
import { tuning } from './tuning'

export function repForRank(rank: number): number {
  if (rank <= tuning.maxTieredRank) return tuning.rankRepFactor * rank * (rank - 1)
  return repForRank(tuning.maxTieredRank) + (rank - tuning.maxTieredRank) * tuning.legendRepStep
}

export function rankForRep(rep: number): number {
  let rank = 1
  while (repForRank(rank + 1) <= rep) rank++
  return rank
}

export function ranksCrossed(repBefore: number, repAfter: number): number[] {
  const ranks: number[] = []
  for (let r = rankForRep(repBefore) + 1; r <= rankForRep(repAfter); r++) ranks.push(r)
  return ranks
}

/** Highest item tier a Rank's Offer may draw from; Infinity for Legend Ranks. */
export function tierForRank(rank: number): number {
  if (rank > tuning.maxTieredRank) return Infinity
  // Ranks 2–4 → Tier 1, 5–8 → 2, 9–12 → 3, 13–16 → 4, 17–20 → 5
  return rank <= 4 ? 1 : Math.ceil((rank - 4) / 4) + 1
}

export const isMoveRank = (rank: number): boolean =>
  rank <= tuning.maxTieredRank && rank % tuning.moveOfferEvery === 0

/** The first Club Rank whose Offer can include the item. */
export function unlockRank(entry: Item): number {
  if (entry.slot === 'move') return entry.tier === 0 ? 1 : tuning.moveOfferEvery
  let rank = 1
  while (entry.tier > 0 && (rank === 1 || isMoveRank(rank) || tierForRank(rank) < entry.tier))
    rank++
  return rank
}

export const rankName = (rank: number): string =>
  [
    'Stray',
    'Pup',
    'Scrapper',
    'Runner',
    'Racer',
    'Chaser',
    'Sprinter',
    'Hound',
    'Ace',
    'Pack Rider',
    'Street Captain',
    'Night Racer',
    'Neon Ace',
    'Alley Legend',
    'Pack Leader',
    'Big Dog',
    'Iron Paw',
    'Alpha',
    'Club Champion',
    'Top Dog',
  ][rank - 1] ?? `Legend ${rank - tuning.maxTieredRank}`

function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}

/** `moves` decides whether to offer signature moves first; a Rank's own Offer does so every fifth Rank. */
export function makeOffer(
  rank: number,
  ownedIds: readonly string[],
  seed: number,
  moves: boolean = isMoveRank(rank),
): string[] {
  const owned = new Set(ownedIds)
  const random = seededRandom(seed * 7919 + rank)
  const unowned = catalog.filter((i) => !owned.has(i.id))

  if (moves) {
    const left = unowned.filter((i) => i.slot === 'move')
    if (left.length > 0)
      return shuffled(left, random)
        .slice(0, tuning.offerSize)
        .map((i) => i.id)
  }

  const legend = rank > tuning.maxTieredRank
  const maxTier = tierForRank(rank)
  const pool = unowned.filter((i) => (legend ? true : i.slot !== 'move' && i.tier <= maxTier))
  if (pool.length === 0) return []

  // Newest tier first, so a Rank shows off what it just unlocked.
  const newest = Math.max(...pool.map((i) => i.tier))
  const ordered = [
    ...shuffled(
      pool.filter((i) => i.tier === newest),
      random,
    ),
    ...shuffled(
      pool.filter((i) => i.tier !== newest),
      random,
    ),
  ]

  const picks: Item[] = []
  const thinnest = thinnestSlot(ownedIds, pool)
  const thin = thinnest && ordered.find((i) => i.slot === thinnest)
  if (thin) picks.push(thin)
  for (const candidate of ordered) {
    if (picks.length >= tuning.offerSize) break
    if (!picks.includes(candidate)) picks.push(candidate)
  }
  return shuffled(picks, random).map((i) => i.id)
}

function thinnestSlot(ownedIds: readonly string[], pool: Item[]): Slot | null {
  const ownedSet = new Set(ownedIds)
  const counts = gearSlots
    .filter((slot) => pool.some((i) => i.slot === slot))
    .map((slot) => ({
      slot,
      count: catalog.filter((i) => i.slot === slot && ownedSet.has(i.id)).length,
    }))
  counts.sort((a, b) => a.count - b.count)
  return counts[0]?.slot ?? null
}
