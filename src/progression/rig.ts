import type { RaceTraits } from '../racing/traits'
import { item, statNames, type Stat } from './catalog'
import { tuning } from './tuning'

export type Rig = {
  dog: string
  /** The signature move, which brings the perk for Challenge Rides. */ move: string
  bike: string
  head: string | null
  neck: string | null
  trail: string | null
}
export type Stats = Record<Stat, number>

export const rigItemIds = (rig: Rig): string[] =>
  [rig.dog, rig.move, rig.bike, rig.head, rig.neck, rig.trail].filter(
    (id): id is string => id !== null,
  )

export function rigStats(rig: Rig): Stats {
  const stats = Object.fromEntries(statNames.map((s) => [s, tuning.statBase])) as Stats
  for (const id of rigItemIds(rig)) {
    for (const [stat, value] of Object.entries(item(id).stats) as [Stat, number][])
      stats[stat] += value
  }
  for (const stat of statNames) stats[stat] = Math.min(tuning.statMax, Math.max(0, stats[stat]))
  return stats
}

/** What a Rig does in a Race. It does nothing in any other Ride. */
export function raceTraits(stats: Stats): RaceTraits {
  const at = (trait: keyof RaceTraits, stat: Stat) => {
    const [low, high] = tuning.traits[trait]
    return low + ((high - low) * stats[stat]) / tuning.statMax
  }
  return {
    corner: at('corner', 'cornering'),
    brakeSlope: at('brakeSlope', 'braking'),
    cardSeconds: at('cardSeconds', 'cards'),
    drag: at('drag', 'aero'),
    saving: at('saving', 'drafting'),
    lineSaving: at('lineSaving', 'drafting'),
    wake: at('wake', 'wake'),
  }
}

export function describeEffect(stat: Stat, stats: Stats): string {
  const t = raceTraits(stats)
  const pct = (share: number) => `${Math.round(share * 100)}%`
  switch (stat) {
    case 'cornering':
      return `Corners ${pct(t.corner - 1)} over the posted speed`
    case 'braking':
      return `Brakes like a ${(t.brakeSlope * 100).toFixed(1)}% climb`
    case 'cards':
      return `A card for every ${Math.round(t.cardSeconds)} s above FTP`
    case 'aero':
      return `${pct(1 - t.drag)} less air drag`
    case 'drafting':
      return `Saves ${pct(t.saving)} of air drag on a wheel, ${pct(t.lineSaving)} behind two`
    case 'wake':
      return `${pct(1 - t.wake)} less draft for riders behind you`
  }
}
