// Turns what a speech recognizer heard into a card to play.
import type { CardId } from '../racing/cards'

/** How each card may be heard, including common mishearings. Spaces and hyphens are ignored. */
const heard: Record<CardId, string[]> = {
  aero: ['aero', 'arrow', 'airo', 'arrowtuck'],
  slipstream: ['slipstream', 'slip'],
  'rocket-bone': ['rocket'],
  'squeaky-toy': ['squeaky', 'squeaki', 'sneakytoy'],
  autopilot: ['autopilot', 'pilot'],
}

/** "Play" and the card's name, or "play card" while only one is held. The last command wins. */
export function spokenCard(transcript: string, hand: readonly CardId[]): CardId | null {
  const words = transcript.toLowerCase().replace(/[^a-z\s-]/g, '')
  const commands = words
    .split(/\bplay\b/)
    .slice(1)
    .map((after) => after.replace(/[\s-]/g, ''))
  for (const after of commands.reverse()) {
    const named = hand.find((id) => heard[id].some((name) => after.startsWith(name)))
    if (named) return named
    if (hand.length === 1 && after.startsWith('card')) return hand[0]!
  }
  return null
}

/** Words to help the recognizer listen for. */
export const cardPhrases = [
  'play Aero Tuck',
  'play Slipstream',
  'play Rocket Bone',
  'play Squeaky Toy',
  'play Autopilot',
  'play card',
]
