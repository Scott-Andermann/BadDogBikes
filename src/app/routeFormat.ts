// Plain-word text and numbers for the Route screens, kept apart from the views so they can be tested.
import type { RouteLayout } from '../race/routes'
import type { SpillKind } from '../route/spill'
import { trapApproach, trapOutcome, type StopCue, type TrapResult, type TrapRider, type trapView } from '../route/speedTraps'

/** `m:ss`, or `h:mm:ss` from an hour up. Rounds to the nearest second. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

export const formatLaps = (laps: number): string => `${laps} lap${laps > 1 ? 's' : ''}`

export const formatKm = (meters: number): string => `${(meters / 1000).toFixed(1)} km`

/** Difference to a best time: "−0:12" is faster, "+0:05" slower. */
export const formatDiff = (seconds: number): string => `${seconds < 0 ? '−' : '+'}${formatTime(Math.abs(seconds))}`

/** How a finish compares with the best time, or null for a Forfeit. */
export function bestLine(finishSeconds: number | null, previousBest: number | null, isBest: boolean): string | null {
  if (finishSeconds === null) return null
  if (previousBest === null) return 'First finish · now your best'
  if (isBest) return `New best · ${formatDiff(finishSeconds - previousBest)} on ${formatTime(previousBest)}`
  return `Best stays ${formatTime(previousBest)} · ${formatDiff(finishSeconds - previousBest)}`
}

export const spillName: Record<SpillKind, string> = {
  fishtail: 'Fishtail', spinout: 'Spinout', wipeout: 'Wipeout', flat: 'Flat tire', chain: 'Dropped chain',
}

export type TrapTone = 'info' | 'good' | 'bad'
type TrapView = ReturnType<typeof trapView>

/** The banner on the Ride screen, or null when no trap is near. What to do with the pedals is in `stopText`. Never relies on color alone. */
export function trapBanner(v: TrapView): { text: string; tone: TrapTone } | null {
  switch (v.state) {
    case 'warn':
    case 'braking': return { text: `Corner ahead · ${Math.round(v.targetKmh)} km/h · ${Math.max(0, Math.round(v.metersToCorner / 5) * 5)} m`, tone: 'info' }
    case 'ready': return { text: `Hold ${Math.round(v.targetKmh)} km/h or less · ${Math.max(0, Math.round(v.metersToCorner / 5) * 5)} m`, tone: 'good' }
    case 'cleared': return { text: '✓ Cleared', tone: 'good' }
    case 'busted': return { text: v.spill ? `✕ Too fast · ${spillName[v.spill]}` : '✕ Too fast', tone: 'bad' }
    case 'none': return null
  }
}

/** The block in the middle of the screen: what to do with the pedals, in as few words as can be read while riding. */
export function stopText(cue: StopCue, speedKmh: number): { small: string; big: string; note: string; tone: TrapTone } {
  if (cue.kind === 'repair') {
    const small = spillName[cue.issue]
    return cue.pedaling
      ? { small, big: 'STOP PEDALING', note: `Repair paused · ${cue.seconds} s left`, tone: 'bad' }
      : { small, big: `${cue.seconds}`, note: 'Fixing it · legs still', tone: 'info' }
  }
  const note = `${Math.round(speedKmh)} → ${Math.round(cue.targetKmh)} km/h`
  switch (cue.kind) {
    case 'soon': return { small: 'Stop pedaling in', big: `${cue.seconds}`, note, tone: 'info' }
    case 'now': return { small: '', big: 'STOP PEDALING', note, tone: 'bad' }
    case 'coasting': return { small: '', big: 'Keep coasting', note, tone: 'good' }
  }
}

/** Text for a screen reader's live region. It only changes when the trap's state does, so it is not read out every tick. */
export function trapAnnouncement(v: TrapView): string {
  switch (v.state) {
    case 'warn': return `Speed Trap ahead. Slow to ${Math.round(v.targetKmh)} kilometers per hour.`
    case 'ready': return `Slow enough. Hold ${Math.round(v.targetKmh)} kilometers per hour or less to the corner.`
    case 'braking': return `Braking zone. Stop pedaling to slow to ${Math.round(v.targetKmh)} kilometers per hour.`
    case 'cleared': return 'Speed Trap cleared.'
    case 'busted': {
      const what = v.spill ? ` ${spillName[v.spill]}.` : ''
      return `Too fast.${what}${v.spill === 'flat' || v.spill === 'chain' ? ' Stop pedaling until it is fixed.' : ''}`
    }
    case 'none': return ''
  }
}

/** A result and the next approach can change independently on the same tick. */
export function createTrapAnnouncementTracker(): (rider: TrapRider) => string {
  let lastOutcome = ''
  let lastApproach = ''
  return (rider) => {
    const messages: string[] = []
    const outcome = trapOutcome(rider)
    if (outcome) {
      const message = trapAnnouncement(outcome)
      const key = `${rider.traps.results.at(-1)?.index}:${message}`
      if (key !== lastOutcome) messages.push(message)
      lastOutcome = key
    }
    const approach = trapApproach(rider)
    const message = approach ? trapAnnouncement(approach) : ''
    const key = message ? `${rider.traps.next}:${message}` : ''
    if (key && key !== lastApproach) messages.push(message)
    lastApproach = key
    return messages.join(' ')
  }
}

/** How one Speed Trap went, over every lap it was ridden. */
export function trapLine(passes: TrapResult[]): string {
  const [first] = passes
  if (!first) return 'not reached'
  const cleared = passes.filter((r) => r.cleared).length
  // Rides saved before Spills have penalties instead.
  const penalty = passes.reduce((sum, r) => sum + (r.penaltySeconds ?? 0), 0)
  const cost = penalty > 0 ? ` · +${penalty.toFixed(1)} s` : ''
  if (passes.length === 1) return first.cleared ? '✓ Cleared' : `✕ ${Math.round(first.speedKmh)} km/h${first.spill ? ` · ${spillName[first.spill]}` : cost}`
  return cleared === passes.length ? `✓ Cleared ${cleared}×` : `✕ Cleared ${cleared} of ${passes.length}${cost}`
}

/** The road's height along the Route as bars from 0 to 1, with the traps' places from 0 to 1 along it. */
export function routeProfile(layout: RouteLayout, columns: number): { heights: number[]; traps: number[] } {
  const rise: number[] = [0]
  for (const slope of layout.slopes) rise.push(rise[rise.length - 1]! + slope * layout.stepMeters)
  const low = Math.min(...rise)
  const span = Math.max(1, Math.max(...rise) - low)
  const heights = Array.from({ length: columns }, (_, i) => {
    const at = Math.min(rise.length - 1, Math.round((i / Math.max(1, columns - 1)) * (rise.length - 1)))
    return (rise[at]! - low) / span
  })
  return { heights, traps: layout.traps.map((t) => Math.min(1, Math.max(0, t.cornerMeters / layout.lengthMeters))) }
}
