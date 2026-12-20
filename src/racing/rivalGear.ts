// The gear NPCs race on. It follows the rider's Club Rank, so Races get harder as the rider gets better gear to answer with.
import { catalog, gearSlots, type GearSlot, type Item, type Stat } from '../progression/catalog'
import { tierForRank } from '../progression/club'
import { raceTraits, rigStats, type Rig } from '../progression/rig'
import type { RivalRig } from '../race/protocol'
import type { FieldTraits } from './raceSim'
import type { Style } from './tactics'

const looks: Record<Style, { dog: string; bike: string; tint: string }> = {
  attacker: { dog: 'terrier', bike: 'paper-fixie', tint: '#FF786A' },
  engine: { dog: 'greyhound', bike: 'alley-cruiser', tint: '#F2CB68' },
  sitter: { dog: 'greyhound', bike: 'coral-bmx', tint: '#AC8AFF' },
}
export const npcTint = (style: Style): string => looks[style].tint

/** What each style looks for in gear. NPCs play no cards, so Cards is worth nothing to them. */
const wants: Record<Style, Partial<Record<Stat, number>>> = {
  attacker: { aero: 2, wake: 2, cornering: 1 },
  engine: { aero: 2, cornering: 2, braking: 1 },
  sitter: { drafting: 3, cornering: 1, braking: 1 },
}
const styleNames: Style[] = ['attacker', 'engine', 'sitter']

/** The best item for a style in a slot, up to a tier. `turn` picks between the best two, so a field isn't always the same. */
function pick(style: Style, slot: GearSlot, tier: number, turn: number): Item {
  const worth = (i: Item) =>
    Object.entries(i.stats).reduce(
      (sum, [stat, n]) => sum + n * (wants[style][stat as Stat] ?? 0),
      0,
    )
  const best = catalog
    .filter((i) => i.slot === slot && i.tier > 0 && i.tier <= tier)
    .sort((a, b) => worth(b) - worth(a))
  const second = best[1]
  return turn % 2 === 1 && second && worth(second) >= worth(best[0]!) * 0.8 ? second : best[0]!
}

/** One more piece of gear at each Rank, the Bike first, then always a full set. Rank 1 is starter gear, like the rider's. */
export function rivalRigs(rank: number, seed: number): Record<Style, Rig> {
  const rig = (style: Style, at: number): Rig => {
    const { dog, bike } = looks[style]
    const worn: Rig = { dog, move: 'alley-backflip', bike, head: null, neck: null, trail: null }
    gearSlots.slice(0, rank - 1).forEach((slot, i) => {
      worn[slot] = pick(
        style,
        slot,
        tierForRank(rank),
        Math.floor(seed / 2 ** (at * gearSlots.length + i)),
      ).id
    })
    return worn
  }
  return Object.fromEntries(styleNames.map((style, at) => [style, rig(style, at)])) as Record<
    Style,
    Rig
  >
}

/** What everyone's gear is worth in a Race. */
export const fieldTraits = (rider: Rig, rivals: Record<Style, Rig>): FieldTraits => ({
  rider: raceTraits(rigStats(rider)),
  ...Object.fromEntries(styleNames.map((style) => [style, raceTraits(rigStats(rivals[style]))])),
})

export const rivalLook = (style: Style, { dog, bike, head }: Rig): RivalRig => ({
  dog,
  bike,
  head,
  tint: looks[style].tint,
})
