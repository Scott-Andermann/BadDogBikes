// What the Speed Trap card says at this moment, kept apart from the view so it can be tested. Color always comes with a symbol and words.
import { routeTuning } from '../route/routeTuning'
import { stopCue, trapView, upcoming, warning, type TrapRider } from '../route/speedTraps'
import { spillName, type TrapTone } from './routeFormat'

/** The same shapes as on the sign over the corner (TrapBanner.cs). */
export type TrapSymbol = 'slow' | 'stop' | 'check' | 'cross'

export type TrapCard = {
  symbol: TrapSymbol
  tone: TrapTone
  small: string
  big: string
  /** Seconds left, for a countdown. */
  count: number | null
  /** The corner just taken, when the card has already moved on to the next one. */
  result: { text: string; cleared: boolean } | null
  /** Whole km/h to slow to, or null when the card isn't about the next corner. */
  targetKmh: number | null
}

/**
 * The card for the trap that matters now, or null when none is near. Without `prompts` it leaves the approach to the
 * red road surface and only shows repairs and results. A repair comes first, then a corner to slow for, then a Spill, then the last result.
 */
export function trapCard(s: TrapRider, prompts = true): TrapCard | null {
  const view = trapView(s)
  const last = s.traps.results.at(-1)
  const cue = stopCue(s)
  const plain = { count: null, result: null, targetKmh: null }

  if (cue?.kind === 'repair')
    return cue.pedaling
      ? {
          ...plain,
          symbol: 'stop',
          tone: 'bad',
          small: `${spillName[cue.issue]} · ${cue.seconds} s left`,
          big: 'STOP PEDALING',
        }
      : {
          ...plain,
          symbol: 'cross',
          tone: 'info',
          small: spillName[cue.issue],
          big: 'FIXING IT',
          count: cue.seconds,
        }

  const fresh = last && s.seconds - last.at < routeTuning.resultSeconds
  const next = upcoming(s)
  const state = warning(s)
  if (prompts && next && state) {
    const targetKmh = Math.round(next.targetKmh)
    const change = `${Math.round(s.speed * 3.6)} → ${targetKmh} km/h`
    const base = {
      ...plain,
      targetKmh,
      result: fresh
        ? {
            text: last.spill
              ? spillName[last.spill]
              : last.lucky
                ? 'Made it'
                : last.cleared
                  ? 'Cleared'
                  : 'Too fast',
            cleared: last.cleared,
          }
        : null,
    }
    switch (cue?.kind) {
      case 'soon':
        return {
          ...base,
          symbol: 'slow',
          tone: 'info',
          small: change,
          big: 'STOP IN',
          count: cue.seconds,
        }
      case 'now':
        return { ...base, symbol: 'stop', tone: 'bad', small: change, big: 'STOP PEDALING' }
      case 'coasting':
        return { ...base, symbol: 'check', tone: 'good', small: change, big: 'KEEP COASTING' }
    }
    return state === 'ready'
      ? {
          ...base,
          symbol: 'check',
          tone: 'good',
          small: `${targetKmh} km/h or less`,
          big: 'HOLD IT',
        }
      : {
          ...base,
          symbol: 'slow',
          tone: 'info',
          small: 'Speed Trap ahead',
          big: `${targetKmh} km/h`,
        }
  }

  // The corner itself can take a slow rider half a minute, too long to cover the map.
  if (!fresh && !s.traps.spill) return null
  if (last?.lucky && view.state === 'cleared') {
    const over = Math.round(last.speedKmh - view.targetKmh)
    return {
      ...plain,
      symbol: 'check',
      tone: 'good',
      small: `${over} km/h over the limit`,
      big: 'MADE IT!',
    }
  }
  if (view.state === 'cleared')
    return { ...plain, symbol: 'check', tone: 'good', small: 'Speed Trap', big: 'CLEARED' }
  if (view.state === 'busted' && last) {
    const over = Math.max(1, Math.round(last.speedKmh - view.targetKmh))
    return {
      ...plain,
      symbol: 'cross',
      tone: 'bad',
      small: `${over} km/h too fast`,
      big: (view.spill ? spillName[view.spill] : 'Too fast').toUpperCase(),
    }
  }
  return null
}

/** Text for two live regions, so a result and the next warning are each read once. It leaves out the numbers that keep changing. */
export function trapAnnouncements(card: TrapCard | null): { approach: string; result: string } {
  if (!card) return { approach: '', result: '' }
  const { symbol, targetKmh, result } = card
  if (targetKmh !== null)
    return {
      approach:
        symbol === 'slow'
          ? `Speed Trap ahead. Slow to ${targetKmh} kilometers per hour.`
          : symbol === 'stop'
            ? `Stop pedaling to slow to ${targetKmh} kilometers per hour.`
            : `Stay at ${targetKmh} kilometers per hour or less to the corner.`,
      result: result ? (result.cleared ? 'Speed Trap cleared.' : `Too fast. ${result.text}.`) : '',
    }
  if (symbol === 'check') return { approach: '', result: 'Speed Trap cleared.' }
  if (card.count !== null)
    return { approach: '', result: `${card.small}. Keep your legs still until it is fixed.` }
  if (symbol === 'stop') return { approach: '', result: 'Stop pedaling until your bike is fixed.' }
  return { approach: '', result: `Too fast. ${card.big[0]}${card.big.slice(1).toLowerCase()}.` }
}
