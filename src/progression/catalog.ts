export const statNames = ['burst', 'lungs', 'grit', 'nose', 'hustle'] as const
export type Stat = (typeof statNames)[number]
export type StatLine = Partial<Record<Stat, number>>

export type Slot = 'dog' | 'bike' | 'head' | 'neck' | 'trail'
export const gearSlots = ['bike', 'head', 'neck', 'trail'] as const
export type GearSlot = (typeof gearSlots)[number]

export type Perk =
  | 'firstShortcutDouble'
  | 'extraShield'
  | 'firstPassBump'
  | 'bossRepBonus'
  | 'chainRepDouble'
  | 'bossExtraShortcut'
  | 'lastChallengeDouble'
  | 'lossRepDouble'
  | 'fourthUpgrade'
  | 'upgradeRedraw'
  | 'ridingRepBonus'
  | 'streakCapRaised'

export type Item = {
  id: string
  name: string
  slot: Slot
  tier: number // 0 = starter
  stats: StatLine
  color: string
  perk?: Perk
  perkText?: string
}

/** Positive / penalty stat points each tier allows, per item kind. */
export const tierBudgets: Record<number, { bike: [number, number]; accessory: [number, number] }> = {
  0: { bike: [4, 0], accessory: [1, 0] },
  1: { bike: [5, 0], accessory: [2, 0] },
  2: { bike: [7, 1], accessory: [3, 1] },
  3: { bike: [9, 2], accessory: [4, 1] },
  4: { bike: [11, 2], accessory: [5, 1] },
  5: { bike: [13, 3], accessory: [6, 2] },
}

const dog = (id: string, name: string, tier: number, stats: StatLine, color: string, perk: Perk, perkText: string): Item =>
  ({ id, name, slot: 'dog', tier, stats, color, perk, perkText })
const gear = (id: string, name: string, slot: GearSlot, tier: number, stats: StatLine, color: string): Item =>
  ({ id, name, slot, tier, stats, color })

export const catalog: readonly Item[] = [
  // Dogs
  dog('terrier', 'Terrier', 0, { burst: 2 }, '#FF786A', 'firstShortcutDouble', 'First Shortcut of each Run gains double ground'),
  dog('greyhound', 'Greyhound', 0, { lungs: 2 }, '#72B8FF', 'extraShield', '+1 Streak Shield each Run'),
  dog('corgi', 'Corgi', 5, { nose: 2, hustle: 1 }, '#FFA45E', 'firstPassBump', 'First Pass of each Run is raised one Grade'),
  dog('husky', 'Husky', 10, { grit: 2, hustle: 2 }, '#B9ACC9', 'bossRepBonus', 'Boss Rep ×1.5'),
  dog('dalmatian', 'Dalmatian', 15, { hustle: 5 }, '#F5F0FA', 'chainRepDouble', 'Chain Rep doubled'),
  dog('whippet', 'Whippet', 20, { lungs: 2, hustle: 4 }, '#AC8AFF', 'bossExtraShortcut', '+1 Shortcut against the Boss'),
  dog('dachshund', 'Dachshund', 5, { burst: 2, hustle: 1 }, '#E0A066', 'lastChallengeDouble', 'Shortcuts in the last Challenge gain double ground'),
  dog('pug', 'Pug', 5, { nose: 2, hustle: 1 }, '#FFD394', 'upgradeRedraw', 'Redraw one Upgrade Offer each Run'),
  dog('border-collie', 'Border Collie', 10, { hustle: 4 }, '#75E6BF', 'fourthUpgrade', 'Pick from 4 Upgrades instead of 3'),
  dog('bulldog', 'Bulldog', 15, { grit: 2, hustle: 3 }, '#FF98AA', 'lossRepDouble', 'Lost Challenges pay double Rep'),
  dog('shiba', 'Shiba', 15, { hustle: 5 }, '#F477DC', 'streakCapRaised', 'Streak multiplier climbs to ×2.5 instead of ×2'),
  dog('saint-bernard', 'Saint Bernard', 20, { grit: 2, hustle: 4 }, '#FF5A6E', 'ridingRepBonus', '+50% Rep for minutes ridden'),

  // Starter gear
  gear('coral-bmx', 'Coral BMX', 'bike', 0, { burst: 3, grit: 1 }, '#FF786A'),
  gear('alley-cruiser', 'Alley Cruiser', 'bike', 0, { grit: 3, nose: 1 }, '#75E6BF'),
  gear('paper-fixie', 'Paper Fixie', 'bike', 0, { lungs: 2, hustle: 2 }, '#F5F0FA'),
  gear('visor-cap', 'Visor Cap', 'head', 0, { nose: 1 }, '#FFD394'),
  gear('neon-goggles', 'Neon Goggles', 'head', 0, { burst: 1 }, '#54DDF0'),
  gear('red-bandana', 'Red Bandana', 'neck', 0, { grit: 1 }, '#FF5A6E'),
  gear('bell-collar', 'Bell Collar', 'neck', 0, { hustle: 1 }, '#F2CB68'),
  gear('cyan-streak', 'Cyan Streak', 'trail', 0, { lungs: 1 }, '#54DDF0'),
  gear('spark-trail', 'Spark Trail', 'trail', 0, { burst: 1 }, '#FFD394'),

  // Tier 1
  gear('tangerine-trials', 'Tangerine Trials', 'bike', 1, { burst: 3, lungs: 2 }, '#FFA45E'),
  gear('canal-tourer', 'Canal Tourer', 'bike', 1, { grit: 2, nose: 2, hustle: 1 }, '#72B8FF'),
  gear('cat-ear-helmet', 'Cat-Ear Helmet', 'head', 1, { nose: 2 }, '#F477DC'),
  gear('racing-cap', 'Racing Cap', 'head', 1, { burst: 1, lungs: 1 }, '#FF786A'),
  gear('beanie', 'Beanie', 'head', 1, { lungs: 2 }, '#AC8AFF'),
  gear('propeller-cap', 'Propeller Cap', 'head', 1, { hustle: 1, burst: 1 }, '#72B8FF'),
  gear('studded-collar', 'Studded Collar', 'neck', 1, { grit: 2 }, '#B9ACC9'),
  gear('silk-scarf', 'Silk Scarf', 'neck', 1, { hustle: 1, nose: 1 }, '#AC8AFF'),
  gear('bubble-trail', 'Bubble Trail', 'trail', 1, { lungs: 2 }, '#54DDF0'),
  gear('comet-tail', 'Comet Tail', 'trail', 1, { burst: 2 }, '#F2CB68'),

  // Tier 2
  gear('furnace-track', 'Furnace Track', 'bike', 2, { burst: 4, lungs: 3, grit: -1 }, '#FFA45E'),
  gear('lantern-gravel', 'Lantern Gravel', 'bike', 2, { grit: 3, nose: 3, hustle: 1, burst: -1 }, '#FFD394'),
  gear('mirror-shades', 'Mirror Shades', 'head', 2, { burst: 2, nose: 1, grit: -1 }, '#F5F0FA'),
  gear('bucket-hat', 'Bucket Hat', 'head', 2, { hustle: 2, grit: 1, burst: -1 }, '#75E6BF'),
  gear('cowboy-hat', 'Cowboy Hat', 'head', 2, { grit: 2, nose: 1, lungs: -1 }, '#E0A066'),
  gear('chef-hat', 'Chef Hat', 'head', 2, { nose: 2, hustle: 1, burst: -1 }, '#F5F0FA'),
  gear('chain-collar', 'Chain Collar', 'neck', 2, { grit: 3, lungs: -1 }, '#B9ACC9'),
  gear('gold-tag', 'Gold Tag', 'neck', 2, { hustle: 2, nose: 1, lungs: -1 }, '#F2CB68'),
  gear('laser-ribbon', 'Laser Ribbon', 'trail', 2, { burst: 3, nose: -1 }, '#FF5A6E'),
  gear('mist-trail', 'Mist Trail', 'trail', 2, { lungs: 2, grit: 1, hustle: -1 }, '#72B8FF'),

  // Tier 3
  gear('violet-aero', 'Violet Aero', 'bike', 3, { burst: 5, lungs: 4, grit: -2 }, '#AC8AFF'),
  gear('night-market-cargo', 'Night Market Cargo', 'bike', 3, { grit: 3, nose: 3, hustle: 3, lungs: -2 }, '#FFA45E'),
  gear('visor-hud', 'Visor HUD', 'head', 3, { nose: 3, burst: 1, hustle: -1 }, '#54DDF0'),
  gear('mohawk-helmet', 'Mohawk Helmet', 'head', 3, { burst: 2, lungs: 2, nose: -1 }, '#F477DC'),
  gear('pirate-hat', 'Pirate Hat', 'head', 3, { hustle: 3, burst: 1, nose: -1 }, '#B9ACC9'),
  gear('viking-helmet', 'Viking Helmet', 'head', 3, { grit: 3, burst: 1, lungs: -1 }, '#F2CB68'),
  gear('spiked-collar', 'Spiked Collar', 'neck', 3, { grit: 3, burst: 1, hustle: -1 }, '#B9ACC9'),
  gear('neon-bowtie', 'Neon Bowtie', 'neck', 3, { hustle: 3, nose: 1, grit: -1 }, '#F477DC'),
  gear('thunder-trail', 'Thunder Trail', 'trail', 3, { burst: 2, lungs: 2, grit: -1 }, '#FFD394'),
  gear('glitter-wake', 'Glitter Wake', 'trail', 3, { nose: 2, hustle: 2, burst: -1 }, '#F2CB68'),

  // Tier 4
  gear('skyline-disc', 'Skyline Disc', 'bike', 4, { burst: 6, lungs: 5, nose: -2 }, '#72B8FF'),
  gear('harbor-tandem', 'Harbor Tandem', 'bike', 4, { grit: 4, nose: 4, hustle: 3, burst: -2 }, '#75E6BF'),
  gear('crown-helmet', 'Crown Helmet', 'head', 4, { hustle: 3, nose: 2, lungs: -1 }, '#F2CB68'),
  gear('jet-visor', 'Jet Visor', 'head', 4, { burst: 3, lungs: 2, grit: -1 }, '#FF786A'),
  gear('top-hat', 'Top Hat', 'head', 4, { hustle: 3, lungs: 2, burst: -1 }, '#AC8AFF'),
  gear('wizard-hat', 'Wizard Hat', 'head', 4, { nose: 4, lungs: 1, grit: -1 }, '#72B8FF'),
  gear('medal', 'Club Medal', 'neck', 4, { hustle: 3, grit: 2, burst: -1 }, '#F2CB68'),
  gear('hero-cape', 'Hero Cape', 'neck', 4, { burst: 3, grit: 2, nose: -1 }, '#FF5A6E'),
  gear('aurora-trail', 'Aurora Trail', 'trail', 4, { lungs: 3, nose: 2, hustle: -1 }, '#75E6BF'),
  gear('fire-trail', 'Fire Trail', 'trail', 4, { burst: 4, grit: 1, nose: -1 }, '#FFA45E'),

  // Tier 5
  gear('moonline-hyper', 'Moonline Hyper', 'bike', 5, { burst: 7, lungs: 6, grit: -3 }, '#AC8AFF'),
  gear('top-dog-chopper', 'Top Dog Chopper', 'bike', 5, { grit: 5, nose: 4, hustle: 4, lungs: -3 }, '#F2CB68'),
  gear('halo-helmet', 'Halo Helmet', 'head', 5, { nose: 4, grit: 2, burst: -2 }, '#F5F0FA'),
  gear('ace-goggles', 'Ace Goggles', 'head', 5, { burst: 4, lungs: 2, hustle: -2 }, '#54DDF0'),
  gear('astronaut-helmet', 'Astronaut Helmet', 'head', 5, { lungs: 4, nose: 2, burst: -2 }, '#F5F0FA'),
  gear('samurai-helmet', 'Samurai Helmet', 'head', 5, { burst: 3, grit: 3, nose: -2 }, '#FF5A6E'),
  gear('champion-sash', 'Champion Sash', 'neck', 5, { hustle: 4, nose: 2, grit: -2 }, '#F477DC'),
  gear('iron-collar', 'Iron Collar', 'neck', 5, { grit: 4, lungs: 2, nose: -2 }, '#B9ACC9'),
  gear('supernova-trail', 'Supernova Trail', 'trail', 5, { burst: 3, lungs: 3, hustle: -2 }, '#FF786A'),
  gear('rainbow-wake', 'Rainbow Wake', 'trail', 5, { hustle: 3, nose: 3, lungs: -2 }, '#F477DC'),
]

const byId = new Map(catalog.map((item) => [item.id, item]))
export function item(id: string): Item {
  const found = byId.get(id)
  if (!found) throw new Error(`Unknown item ${id}`)
  return found
}

export const starterIds = catalog.filter((i) => i.tier === 0).map((i) => i.id)

/** Returns a description of each way the item breaks its tier budget; empty when it fits. */
export function budgetProblems(entry: Item): string[] {
  if (entry.slot === 'dog') {
    const extra = entry.tier / 5
    const own = statNames.map((stat) => (entry.stats[stat] ?? 0) - (stat === 'hustle' ? extra : 0)).filter((value) => value !== 0)
    return own.length === 1 && own[0] === 2 ? [] : [`a Dog gives exactly +2 to one stat, and +${extra} Hustle at tier ${entry.tier}`]
  }
  const budget = tierBudgets[entry.tier]
  if (!budget) return [`no budget for tier ${entry.tier}`]
  const [plus, minus] = entry.slot === 'bike' ? budget.bike : budget.accessory
  const values = Object.values(entry.stats)
  const positive = values.filter((v) => v > 0).reduce((a, b) => a + b, 0)
  const penalty = -values.filter((v) => v < 0).reduce((a, b) => a + b, 0)
  const problems: string[] = []
  if (positive !== plus) problems.push(`positive points ${positive}, expected ${plus}`)
  if (penalty !== minus) problems.push(`penalty points ${penalty}, expected ${minus}`)
  return problems
}
