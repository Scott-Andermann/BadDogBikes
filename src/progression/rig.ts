import { item, statNames, type Stat } from './catalog'
import { tuning } from './tuning'

export type Rig = { dog: string; bike: string; head: string | null; neck: string | null; trail: string | null }
export type Stats = Record<Stat, number>

export type Effects = {
  burstMultiplier: number
  shortcutsPerChallenge: number
  shields: number
  noseChance: number
  hustleMultiplier: number
}

export const rigItemIds = (rig: Rig): string[] =>
  [rig.dog, rig.bike, rig.head, rig.neck, rig.trail].filter((id): id is string => id !== null)

export function rigStats(rig: Rig): Stats {
  const stats = Object.fromEntries(statNames.map((s) => [s, 0])) as Stats
  for (const id of rigItemIds(rig)) {
    for (const [stat, value] of Object.entries(item(id).stats) as [Stat, number][]) stats[stat] += value
  }
  for (const stat of statNames) stats[stat] = Math.min(stat === 'hustle' ? Infinity : tuning.statMax, Math.max(0, stats[stat]))
  return stats
}

export function rigEffects(stats: Stats): Effects {
  return {
    burstMultiplier: 1 + tuning.burstPerPoint * stats.burst,
    shortcutsPerChallenge: tuning.baseShortcuts + Math.floor(stats.lungs / tuning.lungsPerExtraShortcut),
    shields: Math.floor(stats.grit / tuning.gritPerShield),
    noseChance: tuning.noseChancePerPoint * stats.nose,
    hustleMultiplier: 1 + tuning.hustlePerPoint * stats.hustle,
  }
}

export function describeEffect(stat: Stat, stats: Stats): string {
  const e = rigEffects(stats)
  switch (stat) {
    case 'burst': return `Shortcuts gain ${Math.round((e.burstMultiplier - 1) * 100)}% more ground`
    case 'lungs': return `${e.shortcutsPerChallenge} Shortcut${e.shortcutsPerChallenge === 1 ? '' : 's'} per Challenge`
    case 'grit': return `${e.shields} Streak Shield${e.shields === 1 ? '' : 's'} per Run`
    case 'nose': return `${Math.round(e.noseChance * 100)}% chance to raise a Pass one Grade`
    case 'hustle': return `+${Math.round((e.hustleMultiplier - 1) * 100)}% Rep`
  }
}
