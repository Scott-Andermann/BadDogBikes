import type { RivalQuirk } from '../game/challengeSim'

export type RideLength = 'short' | 'standard' | 'long'

export const demo = {
  challengeSeconds: 60,
  /** Long enough to read three Upgrades. */
  recoverySeconds: 15,
  warmupSeconds: 4,
  cooldownSeconds: 3,
  /** The Dog's speed outside Challenges, where 1 is riding the Plan. */
  cruiseSpeed: 0.75,
  minutes: { warmup: 10, challenge: 8, recovery: 4, cooldown: 5 },
} as const

const minutesFor = (challenges: number) =>
  demo.minutes.warmup + challenges * demo.minutes.challenge + (challenges - 1) * demo.minutes.recovery + demo.minutes.cooldown

export const rideLengths: Record<RideLength, { label: string; challenges: number; minutes: number }> = {
  short: { label: 'Short', challenges: 3, minutes: minutesFor(3) },
  standard: { label: 'Standard', challenges: 5, minutes: minutesFor(5) },
  long: { label: 'Long', challenges: 7, minutes: minutesFor(7) },
}

export type PlannedChallenge = {
  name: string
  quirk: RivalQuirk
  quirkText: string
  pctFtp: number
  rivalPace: number
  isBoss: boolean
}

const rivals: { name: string; quirk: RivalQuirk; quirkText: string }[] = [
  { name: 'Sparky', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Tread', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Moxie', quirk: 'closer', quirkText: 'Saves it for the finish' },
  { name: 'Rocket', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Biscuit', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Nova', quirk: 'closer', quirkText: 'Saves it for the finish' },
]

/** Threshold Plan for the demo: deeper Depth never makes it easier. */
export function planChallenges(length: RideLength, depth: number, seed: number): PlannedChallenge[] {
  const count = rideLengths[length].challenges
  const list: PlannedChallenge[] = []
  for (let i = 0; i < count - 1; i++) {
    const rival = rivals[(seed + i) % rivals.length]!
    list.push({
      ...rival,
      pctFtp: Math.min(1.1, 0.95 + 0.02 * (depth - 1) + 0.03 * (i % 3)),
      rivalPace: 1.02 + 0.01 * depth,
      isBoss: false,
    })
  }
  list.push({
    name: 'Big Ember',
    quirk: 'closer',
    quirkText: 'Furnace District Boss: a brutal last third',
    pctFtp: Math.min(1.15, 1.02 + 0.02 * (depth - 1)),
    rivalPace: 1.06 + 0.02 * depth,
    isBoss: true,
  })
  return list
}
