// Plain-word text and numbers for the Route screens, kept apart from the views so they can be tested.
import type { RouteLayout } from '../race/routes'
import type { trapView } from '../route/speedTraps'

/** `m:ss`, or `h:mm:ss` from an hour up. Rounds to the nearest second. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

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

export type TrapTone = 'info' | 'good' | 'bad'
type TrapView = ReturnType<typeof trapView>

/** The banner on the Ride screen, or null when no trap is near. Never relies on color alone. */
export function trapBanner(v: TrapView, speedKmh: number): { text: string; tone: TrapTone } | null {
  switch (v.state) {
    case 'warn': return { text: `Brake to ${v.targetKmh} km/h · ${Math.max(0, Math.round(v.metersToCorner / 5) * 5)} m`, tone: 'info' }
    case 'braking': return { text: `Ease off · ${Math.round(speedKmh)} → ${v.targetKmh} km/h · trainer braking`, tone: 'info' }
    case 'cleared': return { text: '✓ Cleared', tone: 'good' }
    case 'busted': return { text: `✕ Too fast · +${v.penaltySeconds.toFixed(1)} s`, tone: 'bad' }
    case 'none': return null
  }
}

/** Text for a screen reader's live region. It only changes when the trap's state does, so it is not read out every tick. */
export function trapAnnouncement(v: TrapView): string {
  switch (v.state) {
    case 'warn': return `Speed Trap ahead. Slow to ${v.targetKmh} kilometers per hour.`
    case 'braking': return `Braking zone. Ease off to ${v.targetKmh} kilometers per hour.`
    case 'cleared': return 'Speed Trap cleared.'
    case 'busted': return `Too fast. ${v.penaltySeconds.toFixed(1)} seconds added.`
    case 'none': return ''
  }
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
  return { heights, traps: layout.traps.map((t) => Math.min(1, t.cornerMeters / layout.lengthMeters)) }
}
