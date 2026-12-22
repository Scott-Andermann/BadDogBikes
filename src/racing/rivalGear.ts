// The gear NPCs race on. It follows the rider's Club Rank, so Races get harder as the rider gets better gear to answer with.
import { catalog, gearSlots, type GearSlot, type Item, type Stat } from '../progression/catalog'
import { tierForRank } from '../progression/club'
import { raceTraits, rigStats, type Rig } from '../progression/rig'
import type { RivalRig } from '../race/protocol'
import type { FieldTraits } from './raceSim'
import { field, type RivalId, type RivalProfile, type Style } from './tactics'

/** Each rival has a Dog and a color of its own. The bike is what it rides before it has earned gear. */
const looks: Record<RivalId, { dog: string; bike: string; tint: string }> = {
  sparky: { dog: 'terrier', bike: 'paper-fixie', tint: '#FF786A' },
  rocket: { dog: 'whippet', bike: 'paper-fixie', tint: '#FF9F2E' },
  pepper: { dog: 'shiba', bike: 'paper-fixie', tint: '#FF7AC6' },
  tread: { dog: 'greyhound', bike: 'alley-cruiser', tint: '#F2E05A' },
  biscuit: { dog: 'husky', bike: 'alley-cruiser', tint: '#D9AE84' },
  diesel: { dog: 'bulldog', bike: 'alley-cruiser', tint: '#5FD08A' },
  moxie: { dog: 'border-collie', bike: 'coral-bmx', tint: '#AC8AFF' },
  nova: { dog: 'dalmatian', bike: 'coral-bmx', tint: '#5CB6FF' },
  ziggy: { dog: 'corgi', bike: 'coral-bmx', tint: '#B4E83C' },
}
export const npcTint = (id: RivalId): string => looks[id].tint

/** What each style looks for in gear. NPCs play no cards, so Cards is worth nothing to them. */
const wants: Record<Style, Partial<Record<Stat, number>>> = {
  attacker: { aero: 2, wake: 2, cornering: 1 },
  engine: { aero: 2, cornering: 2, braking: 1 },
  sitter: { drafting: 3, cornering: 1, braking: 1 },
}
/** The first of each style, then the second, then the third, so a style's rivals don't all wear the same. */
const rivals = [0, 1, 2].flatMap((turn) => Object.values(field).map((all) => all[turn]!))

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

/** What each rival rides. One more piece of gear at each Rank, the Bike first, then always a full set. Rank 1 is starter gear, like the rider's. */
export function rivalRigs(rank: number, seed: number): Record<RivalId, Rig> {
  const rig = ({ id, style }: RivalProfile, at: number): Rig => {
    const { dog, bike } = looks[id]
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
  return Object.fromEntries(rivals.map((x, at) => [x.id, rig(x, at)])) as Record<RivalId, Rig>
}

/** What everyone's gear is worth in a Race. */
export const fieldTraits = (rider: Rig, rigs: Record<RivalId, Rig>): FieldTraits => ({
  rider: raceTraits(rigStats(rider)),
  ...Object.fromEntries(rivals.map(({ id }) => [id, raceTraits(rigStats(rigs[id]))])),
})

export const rivalLook = (id: RivalId, { dog, bike, head }: Rig): RivalRig => ({
  dog,
  bike,
  head,
  tint: looks[id].tint,
})
