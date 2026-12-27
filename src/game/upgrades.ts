// Run-scoped Upgrades: pick one of three in each Recovery, kept until the Ride ends.
// They change points and the race. Only Autopilot eases the workout, for a fixed 10 s (ADR 0005).

/** `score` Upgrades add Rep directly; `race` Upgrades help win the race that Rep comes from. */
export type UpgradeKind = 'score' | 'race'
export type Upgrade = {
  id: UpgradeId
  name: string
  text: (copies: number) => string
  kind: UpgradeKind
  max: number
}

export const upgradeTuning = {
  biscuitRep: 10,
  multiplierStep: 0.25,
  passRep: 25,
  raceWinRep: 40,
  snowballRepPerStreak: 5,
  shortcutRep: 20,
  comebackRep: 60,
  aeroStep: 0.04,
  burstStep: 0.5,
  draftSpeed: 0.06,
  /** Share of the Challenge the Rival spends standing still at the start. */
  distraction: 0.04,
  heavyTarget: 0.03,
  heavyMultiplier: 0.5,
  autopilotSeconds: 10,
} as const
const u = upgradeTuning

export type UpgradeId =
  | 'biscuit'
  | 'multiplier'
  | 'clean-paws'
  | 'bounty'
  | 'snowball'
  | 'toll-dodger'
  | 'comeback'
  | 'streak-keeper'
  | 'polish'
  | 'heavy-collar'
  | 'aero'
  | 'autopilot'
  | 'slipstream'
  | 'trail-map'
  | 'rocket-bone'
  | 'squeaky-toy'

const pct = (share: number) => `${Math.round(share * 100)}%`

export const upgrades: Upgrade[] = [
  {
    id: 'biscuit',
    name: 'Pocket Biscuit',
    text: (n) => `+${u.biscuitRep * n} Rep every Challenge`,
    kind: 'score',
    max: 5,
  },
  {
    id: 'multiplier',
    name: 'Neon Multiplier',
    text: (n) => `+${pct(u.multiplierStep * n)} Challenge Rep`,
    kind: 'score',
    max: 4,
  },
  {
    id: 'clean-paws',
    name: 'Clean Paws',
    text: (n) => `+${u.passRep * n} Rep per Pass`,
    kind: 'score',
    max: 3,
  },
  {
    id: 'bounty',
    name: 'Rival Bounty',
    text: (n) => `+${u.raceWinRep * n} Rep per race won`,
    kind: 'score',
    max: 3,
  },
  {
    id: 'snowball',
    name: 'Snowball',
    text: (n) => `+${u.snowballRepPerStreak * n} Rep per Streak step, every Challenge`,
    kind: 'score',
    max: 3,
  },
  {
    id: 'toll-dodger',
    name: 'Toll Dodger',
    text: (n) => `+${u.shortcutRep * n} Rep per Shortcut taken`,
    kind: 'score',
    max: 3,
  },
  {
    id: 'comeback',
    name: 'Comeback Kid',
    text: (n) => `+${u.comebackRep * n} Rep for a win after trailing at halfway`,
    kind: 'score',
    max: 2,
  },
  {
    id: 'streak-keeper',
    name: 'Streak Keeper',
    text: (n) =>
      n === 1
        ? 'One missed Challenge keeps your Streak'
        : `${n} missed Challenges keep your Streak`,
    kind: 'score',
    max: 3,
  },
  {
    id: 'polish',
    name: 'Chrome Polish',
    text: (n) =>
      n === 1 ? 'Your next Pass goes up one Grade' : `Your next ${n} Passes go up one Grade`,
    kind: 'score',
    max: 2,
  },
  {
    id: 'heavy-collar',
    name: 'Heavy Collar',
    text: (n) =>
      `Risk: target +${pct(u.heavyTarget * n)}, Challenge Rep +${pct(u.heavyMultiplier * n)}`,
    kind: 'score',
    max: 2,
  },
  {
    id: 'aero',
    name: 'Aero Tuck',
    text: (n) => `+${pct(u.aeroStep * n)} speed`,
    kind: 'race',
    max: 3,
  },
  {
    id: 'autopilot',
    name: 'Autopilot',
    text: (n) =>
      `${n === 1 ? 'Once' : `${n} times`} per Challenge: ${u.autopilotSeconds} s of easy pedaling at full speed`,
    kind: 'race',
    max: 2,
  },
  {
    id: 'slipstream',
    name: 'Slipstream',
    text: (n) => `+${pct(u.draftSpeed * n)} speed while close behind the Rival`,
    kind: 'race',
    max: 2,
  },
  {
    id: 'trail-map',
    name: 'Trail Map',
    text: (n) => `+${n} Shortcut${n === 1 ? '' : 's'} per Challenge`,
    kind: 'race',
    max: 2,
  },
  {
    id: 'rocket-bone',
    name: 'Rocket Bone',
    text: (n) => `Shortcuts gain ${pct(u.burstStep * n)} more ground`,
    kind: 'race',
    max: 3,
  },
  {
    id: 'squeaky-toy',
    name: 'Squeaky Toy',
    text: (n) => `The Rival is distracted at the start${n === 1 ? '' : ', for longer'}`,
    kind: 'race',
    max: 2,
  },
]

export const upgrade = (id: UpgradeId): Upgrade => upgrades.find((x) => x.id === id)!
const count = (held: readonly UpgradeId[], id: UpgradeId) => held.filter((h) => h === id).length

/**
 * Different Upgrades (three unless `size` says otherwise) with at least one of each kind, skipping any already at their limit.
 * `refused` cards from a redrawn Offer come back only when nothing else is left.
 */
export function offerUpgrades(
  held: readonly UpgradeId[],
  random: () => number,
  { size = 3, refused = [] }: { size?: number; refused?: readonly UpgradeId[] } = {},
): UpgradeId[] {
  const pool = upgrades.filter((x) => count(held, x.id) < x.max)
  const picks: Upgrade[] = []
  const draw = (from: Upgrade[]) => {
    const unpicked = from.filter((x) => !picks.includes(x))
    const fresh = unpicked.filter((x) => !refused.includes(x.id))
    const left = fresh.length > 0 ? fresh : unpicked
    if (left.length > 0) picks.push(left[Math.floor(random() * left.length)]!)
  }
  draw(pool.filter((x) => x.kind === 'score'))
  draw(pool.filter((x) => x.kind === 'race'))
  while (picks.length < Math.min(size, pool.length)) draw(pool)
  return picks.map((x) => x.id)
}

/** What held Upgrades change in a Challenge's race. */
export type RaceBoosts = {
  speed: number
  draft: number
  distraction: number
  autopilots: number
  extraShortcuts: number
  burst: number
  target: number
}
export const noBoosts: RaceBoosts = {
  speed: 1,
  draft: 0,
  distraction: 0,
  autopilots: 0,
  extraShortcuts: 0,
  burst: 1,
  target: 1,
}

export const raceBoosts = (held: readonly UpgradeId[]): RaceBoosts => ({
  speed: 1 + u.aeroStep * count(held, 'aero'),
  draft: u.draftSpeed * count(held, 'slipstream'),
  distraction: u.distraction * count(held, 'squeaky-toy'),
  autopilots: count(held, 'autopilot'),
  extraShortcuts: count(held, 'trail-map'),
  burst: 1 + u.burstStep * count(held, 'rocket-bone'),
  target: 1 + u.heavyTarget * count(held, 'heavy-collar'),
})

export type ScoreBonus = { bonusRep: number; repMultiplier: number }

/** Extra points for one finished Challenge. `streak` is the Streak after it. */
export function scoreBonus(
  held: readonly UpgradeId[],
  r: {
    passed: boolean
    raceWon: boolean
    streak: number
    shortcutsTaken: number
    comeback: boolean
  },
): ScoreBonus {
  return {
    bonusRep:
      u.biscuitRep * count(held, 'biscuit') +
      (r.passed ? u.passRep * count(held, 'clean-paws') : 0) +
      (r.raceWon ? u.raceWinRep * count(held, 'bounty') : 0) +
      (r.raceWon && r.comeback ? u.comebackRep * count(held, 'comeback') : 0) +
      u.snowballRepPerStreak * r.streak * count(held, 'snowball') +
      u.shortcutRep * r.shortcutsTaken * count(held, 'toll-dodger'),
    repMultiplier:
      1 +
      u.multiplierStep * count(held, 'multiplier') +
      u.heavyMultiplier * count(held, 'heavy-collar'),
  }
}
