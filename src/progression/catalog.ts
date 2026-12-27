export const statNames = ['cornering', 'braking', 'cards', 'aero', 'drafting', 'wake'] as const
export type Stat = (typeof statNames)[number]
export type StatLine = Partial<Record<Stat, number>>

export type Slot = 'dog' | 'move' | 'bike' | 'head' | 'neck' | 'trail'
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
  /** What a signature move looks like. */
  line?: string
}

/** Positive / penalty stat points each tier allows, per item kind. Starter items have none: stats are earned by riding. */
export const tierBudgets: Record<number, { bike: [number, number]; accessory: [number, number] }> =
  {
    0: { bike: [0, 0], accessory: [0, 0] },
    1: { bike: [4, 1], accessory: [2, 0] },
    2: { bike: [6, 1], accessory: [3, 1] },
    3: { bike: [8, 2], accessory: [4, 1] },
    4: { bike: [10, 2], accessory: [5, 1] },
    5: { bike: [13, 3], accessory: [6, 2] },
  }

/** Every Dog is there from the start and rides the same, so anyone can ride as their own. */
const dog = (id: string, name: string, color: string): Item => ({
  id,
  name,
  slot: 'dog',
  tier: 0,
  stats: {},
  color,
})
const move = (
  id: string,
  name: string,
  tier: number,
  color: string,
  perk: Perk,
  perkText: string,
  line: string,
): Item => ({ id, name, slot: 'move', tier, stats: {}, color, perk, perkText, line })
const gear = (
  id: string,
  name: string,
  slot: GearSlot,
  tier: number,
  stats: StatLine,
  color: string,
): Item => ({ id, name, slot, tier, stats, color })

export const catalog: readonly Item[] = [
  // Dogs
  dog('terrier', 'Terrier', '#FF786A'),
  dog('greyhound', 'Greyhound', '#72B8FF'),
  dog('corgi', 'Corgi', '#FFA45E'),
  dog('husky', 'Husky', '#B9ACC9'),
  dog('dalmatian', 'Dalmatian', '#F5F0FA'),
  dog('whippet', 'Whippet', '#AC8AFF'),
  dog('dachshund', 'Dachshund', '#E0A066'),
  dog('pug', 'Pug', '#FFD394'),
  dog('border-collie', 'Border Collie', '#75E6BF'),
  dog('bulldog', 'Bulldog', '#FF98AA'),
  dog('shiba', 'Shiba', '#F477DC'),
  dog('saint-bernard', 'Saint Bernard', '#FF5A6E'),

  // Signature moves: any Dog can do any of them. The animations live in Unity (SignatureMoves.cs), by the same ids.
  move(
    'alley-backflip',
    'Alley Backflip',
    0,
    '#FF786A',
    'firstShortcutDouble',
    'First Shortcut of each Run gains double ground',
    'Full flip, hard landing, waves at the crowd.',
  ),
  move(
    'ghost-sprint',
    'Ghost Sprint',
    0,
    '#72B8FF',
    'extraShield',
    '+1 Streak Shield each Run',
    'Tucks in and surges clean off the rollers.',
  ),
  move(
    'biscuit-hop',
    'Biscuit Hop',
    5,
    '#FFA45E',
    'firstPassBump',
    'First Pass of each Run is raised one Grade',
    'Three big bunny hops, all wiggle.',
  ),
  move(
    'sausage-roll',
    'Sausage Roll',
    5,
    '#E0A066',
    'lastChallengeDouble',
    'Shortcuts in the last Challenge gain double ground',
    'Stretches out long, then rolls all the way over.',
  ),
  move(
    'snort-rocket',
    'Snort Rocket',
    5,
    '#FFD394',
    'upgradeRedraw',
    'Redraw one Upgrade Offer each Run',
    'Builds up one huge sneeze and blasts off on it.',
  ),
  move(
    'moon-howl',
    'Moon Howl',
    10,
    '#B9ACC9',
    'bossRepBonus',
    'Boss Rep ×1.5',
    'Holds a wheelie and howls at the moon.',
  ),
  move(
    'round-up',
    'Round Up',
    10,
    '#75E6BF',
    'fourthUpgrade',
    'Pick from 4 Upgrades instead of 3',
    'Laps the stage low and fast, eyes on you.',
  ),
  move(
    'spot-spin',
    'Spot Spin',
    15,
    '#F5F0FA',
    'chainRepDouble',
    'Chain Rep doubled',
    'Two spins on the front wheel, tongue out.',
  ),
  move(
    'wrecking-ball',
    'Wrecking Ball',
    15,
    '#FF98AA',
    'lossRepDouble',
    'Lost Challenges pay double Rep',
    'Goes up slowly. Comes down all at once.',
  ),
  move(
    'side-eye',
    'Side-Eye',
    15,
    '#F477DC',
    'streakCapRaised',
    'Streak multiplier climbs to ×2.5 instead of ×2',
    'Stops. Judges you. Whips around once.',
  ),
  move(
    'lightning-dash',
    'Lightning Dash',
    20,
    '#AC8AFF',
    'bossExtraShortcut',
    '+1 Shortcut against the Boss',
    'Gone off one side, back from the other.',
  ),
  move(
    'avalanche',
    'Avalanche',
    20,
    '#FF5A6E',
    'ridingRepBonus',
    '+50% Rep for minutes ridden',
    'Rears up tall, wobbles, and shakes the floor.',
  ),

  // Starter gear
  gear('coral-bmx', 'Coral BMX', 'bike', 0, {}, '#FF786A'),
  gear('alley-cruiser', 'Alley Cruiser', 'bike', 0, {}, '#75E6BF'),
  gear('paper-fixie', 'Paper Fixie', 'bike', 0, {}, '#F5F0FA'),
  gear('visor-cap', 'Visor Cap', 'head', 0, {}, '#FFD394'),
  gear('neon-goggles', 'Neon Goggles', 'head', 0, {}, '#54DDF0'),
  gear('red-bandana', 'Red Bandana', 'neck', 0, {}, '#FF5A6E'),
  gear('bell-collar', 'Bell Collar', 'neck', 0, {}, '#F2CB68'),
  gear('cyan-streak', 'Cyan Streak', 'trail', 0, {}, '#54DDF0'),
  gear('spark-trail', 'Spark Trail', 'trail', 0, {}, '#FFD394'),

  // Tier 1
  gear(
    'tangerine-trials',
    'Tangerine Trials',
    'bike',
    1,
    { cornering: 2, braking: 2, aero: -1 },
    '#FFA45E',
  ),
  gear('canal-tourer', 'Canal Tourer', 'bike', 1, { drafting: 3, cards: 1, wake: -1 }, '#72B8FF'),
  gear('cat-ear-helmet', 'Cat-Ear Helmet', 'head', 1, { cornering: 2 }, '#F477DC'),
  gear('racing-cap', 'Racing Cap', 'head', 1, { aero: 1, drafting: 1 }, '#FF786A'),
  gear('beanie', 'Beanie', 'head', 1, { cards: 2 }, '#AC8AFF'),
  gear('propeller-cap', 'Propeller Cap', 'head', 1, { braking: 1, wake: 1 }, '#72B8FF'),
  gear('studded-collar', 'Studded Collar', 'neck', 1, { braking: 2 }, '#B9ACC9'),
  gear('silk-scarf', 'Silk Scarf', 'neck', 1, { aero: 1, wake: 1 }, '#AC8AFF'),
  gear('bubble-trail', 'Bubble Trail', 'trail', 1, { drafting: 2 }, '#54DDF0'),
  gear('comet-tail', 'Comet Tail', 'trail', 1, { wake: 2 }, '#F2CB68'),

  // Tier 2
  gear('furnace-track', 'Furnace Track', 'bike', 2, { aero: 4, cards: 2, braking: -1 }, '#FFA45E'),
  gear(
    'lantern-gravel',
    'Lantern Gravel',
    'bike',
    2,
    { cornering: 3, braking: 3, aero: -1 },
    '#FFD394',
  ),
  gear(
    'mirror-shades',
    'Mirror Shades',
    'head',
    2,
    { cornering: 2, aero: 1, drafting: -1 },
    '#F5F0FA',
  ),
  gear('bucket-hat', 'Bucket Hat', 'head', 2, { cards: 2, drafting: 1, aero: -1 }, '#75E6BF'),
  gear('cowboy-hat', 'Cowboy Hat', 'head', 2, { braking: 2, cards: 1, aero: -1 }, '#E0A066'),
  gear('chef-hat', 'Chef Hat', 'head', 2, { drafting: 3, wake: -1 }, '#F5F0FA'),
  gear('chain-collar', 'Chain Collar', 'neck', 2, { braking: 3, aero: -1 }, '#B9ACC9'),
  gear('gold-tag', 'Gold Tag', 'neck', 2, { cards: 3, cornering: -1 }, '#F2CB68'),
  gear('laser-ribbon', 'Laser Ribbon', 'trail', 2, { aero: 3, braking: -1 }, '#FF5A6E'),
  gear('mist-trail', 'Mist Trail', 'trail', 2, { wake: 2, drafting: 1, cards: -1 }, '#72B8FF'),

  // Tier 3
  gear('violet-aero', 'Violet Aero', 'bike', 3, { aero: 5, wake: 3, cornering: -2 }, '#AC8AFF'),
  gear(
    'night-market-cargo',
    'Night Market Cargo',
    'bike',
    3,
    { drafting: 5, cards: 3, wake: -2 },
    '#FFA45E',
  ),
  gear('visor-hud', 'Visor HUD', 'head', 3, { aero: 3, cornering: 1, cards: -1 }, '#54DDF0'),
  gear('mohawk-helmet', 'Mohawk Helmet', 'head', 3, { cornering: 3, wake: 1, aero: -1 }, '#F477DC'),
  gear('pirate-hat', 'Pirate Hat', 'head', 3, { cards: 3, drafting: 1, braking: -1 }, '#B9ACC9'),
  gear(
    'viking-helmet',
    'Viking Helmet',
    'head',
    3,
    { braking: 3, drafting: 1, aero: -1 },
    '#F2CB68',
  ),
  gear(
    'spiked-collar',
    'Spiked Collar',
    'neck',
    3,
    { braking: 2, cornering: 2, drafting: -1 },
    '#B9ACC9',
  ),
  gear('neon-bowtie', 'Neon Bowtie', 'neck', 3, { cards: 3, wake: 1, cornering: -1 }, '#F477DC'),
  gear(
    'thunder-trail',
    'Thunder Trail',
    'trail',
    3,
    { aero: 2, drafting: 2, braking: -1 },
    '#FFD394',
  ),
  gear('glitter-wake', 'Glitter Wake', 'trail', 3, { drafting: 3, cards: 1, wake: -1 }, '#F2CB68'),

  // Tier 4
  gear('skyline-disc', 'Skyline Disc', 'bike', 4, { aero: 6, wake: 4, cornering: -2 }, '#72B8FF'),
  gear('harbor-tandem', 'Harbor Tandem', 'bike', 4, { drafting: 6, cards: 4, wake: -2 }, '#75E6BF'),
  gear('crown-helmet', 'Crown Helmet', 'head', 4, { cards: 4, drafting: 1, aero: -1 }, '#F2CB68'),
  gear('jet-visor', 'Jet Visor', 'head', 4, { aero: 4, cornering: 1, wake: -1 }, '#FF786A'),
  gear('top-hat', 'Top Hat', 'head', 4, { drafting: 3, cards: 2, aero: -1 }, '#AC8AFF'),
  gear('wizard-hat', 'Wizard Hat', 'head', 4, { wake: 4, cards: 1, braking: -1 }, '#72B8FF'),
  gear('medal', 'Club Medal', 'neck', 4, { cards: 3, braking: 2, wake: -1 }, '#F2CB68'),
  gear('hero-cape', 'Hero Cape', 'neck', 4, { cornering: 3, braking: 2, aero: -1 }, '#FF5A6E'),
  gear(
    'aurora-trail',
    'Aurora Trail',
    'trail',
    4,
    { drafting: 3, wake: 2, cornering: -1 },
    '#75E6BF',
  ),
  gear('fire-trail', 'Fire Trail', 'trail', 4, { aero: 3, wake: 2, cards: -1 }, '#FFA45E'),

  // Tier 5
  gear('moonline-hyper', 'Moonline Hyper', 'bike', 5, { aero: 7, wake: 6, braking: -3 }, '#AC8AFF'),
  gear(
    'top-dog-chopper',
    'Top Dog Chopper',
    'bike',
    5,
    { cornering: 7, braking: 6, aero: -3 },
    '#F2CB68',
  ),
  gear('halo-helmet', 'Halo Helmet', 'head', 5, { wake: 4, aero: 2, cards: -2 }, '#F5F0FA'),
  gear('ace-goggles', 'Ace Goggles', 'head', 5, { cornering: 4, aero: 2, drafting: -2 }, '#54DDF0'),
  gear(
    'astronaut-helmet',
    'Astronaut Helmet',
    'head',
    5,
    { drafting: 4, braking: 2, aero: -2 },
    '#F5F0FA',
  ),
  gear(
    'samurai-helmet',
    'Samurai Helmet',
    'head',
    5,
    { braking: 4, cornering: 2, wake: -2 },
    '#FF5A6E',
  ),
  gear(
    'champion-sash',
    'Champion Sash',
    'neck',
    5,
    { cards: 4, drafting: 2, braking: -2 },
    '#F477DC',
  ),
  gear('iron-collar', 'Iron Collar', 'neck', 5, { braking: 4, drafting: 2, aero: -2 }, '#B9ACC9'),
  gear(
    'supernova-trail',
    'Supernova Trail',
    'trail',
    5,
    { aero: 4, cards: 2, cornering: -2 },
    '#FF786A',
  ),
  gear('rainbow-wake', 'Rainbow Wake', 'trail', 5, { wake: 4, drafting: 2, cards: -2 }, '#F477DC'),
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
  if (entry.slot === 'dog' || entry.slot === 'move')
    return Object.keys(entry.stats).length === 0 ? [] : [`a ${entry.slot} has no stats`]
  const budget = tierBudgets[entry.tier]?.[entry.slot === 'bike' ? 'bike' : 'accessory']
  if (!budget) return [`no budget for tier ${entry.tier}`]
  const [plus, minus] = budget
  const values = Object.values(entry.stats)
  const positive = values.filter((v) => v > 0).reduce((a, b) => a + b, 0)
  const penalty = -values.filter((v) => v < 0).reduce((a, b) => a + b, 0)
  const problems: string[] = []
  if (positive !== plus) problems.push(`positive points ${positive}, expected ${plus}`)
  if (penalty !== minus) problems.push(`penalty points ${penalty}, expected ${minus}`)
  return problems
}
