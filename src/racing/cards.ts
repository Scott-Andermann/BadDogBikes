// Race cards: earned by time above FTP, held two at a time, and played by tap or voice.
import type { UpgradeId } from '../game/upgrades'

/** Race cards share names and art with the Upgrades they came from. */
export type CardId = Extract<
  UpgradeId,
  'aero' | 'slipstream' | 'rocket-bone' | 'squeaky-toy' | 'autopilot'
>

export type Card = { id: CardId; name: string; text: string; seconds: number }

export const cardTuning = {
  /** Seconds above FTP, in total, that earn a card, before the rider's traits. */
  earnSeconds: 60,
  handSize: 2,
  aeroSpeed: 1.04,
  /** Share of the draft left for riders behind an Aero Tuck. */
  aeroWake: 0.5,
  slipstreamSaving: 1.5,
  slipstreamReach: 2,
  /** The most air drag a draft can save, whatever the card and the rider's traits add up to. */
  mostSaving: 0.6,
  rocketLimit: 1.6,
  toySlow: 0.94,
  autopilotLoad: 0.5,
} as const

export const cards: readonly Card[] = [
  {
    id: 'aero',
    name: 'Aero Tuck',
    text: '+4% speed, and half the draft for anyone behind you',
    seconds: 60,
  },
  {
    id: 'slipstream',
    name: 'Slipstream',
    text: 'Drafting saves half as much again, from twice as far',
    seconds: 60,
  },
  { id: 'rocket-bone', name: 'Rocket Bone', text: 'Watts above FTP count double', seconds: 60 },
  {
    id: 'squeaky-toy',
    name: 'Squeaky Toy',
    text: 'The rival ahead is 6% slower, or the one behind if you lead',
    seconds: 60,
  },
  { id: 'autopilot', name: 'Autopilot', text: 'Half the load at the same speed', seconds: 10 },
]
export const card = (id: CardId): Card => cards.find((c) => c.id === id)!

export type CardMeter = { hand: CardId[]; meter: number }

/** Adds time above FTP. A full hand earns nothing, and a card in hand is never drawn again. */
export function earn(
  { hand, meter }: CardMeter,
  effort: number,
  dt: number,
  random: () => number,
  seconds: number = cardTuning.earnSeconds,
): CardMeter {
  if (hand.length >= cardTuning.handSize) return { hand, meter: 0 }
  if (effort <= 1) return { hand, meter }
  const filled = meter + dt
  if (filled < seconds - 1e-6) return { hand, meter: filled }
  const pool = cards.filter((c) => !hand.includes(c.id))
  return { hand: [...hand, pool[Math.floor(random() * pool.length)]!.id], meter: 0 }
}
