// Plain-word text and numbers for the Route screens, kept apart from the views so they can be tested.
import type { RouteLayout } from '../race/routes'
import type { SpillKind } from '../route/spill'
import type { TrapResult } from '../route/speedTraps'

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
export const formatDiff = (seconds: number): string =>
  `${seconds < 0 ? '−' : '+'}${formatTime(Math.abs(seconds))}`

/** A gap to the ghost in tenths, since a whole second is a long way on a lap. */
export const formatGap = (seconds: number): string => {
  const tenths = Math.round(seconds * 10) / 10
  return `${tenths < 0 ? '−' : '+'}${Math.abs(tenths).toFixed(1)} s`
}

/** How a finish compares with the best time, or null for a Forfeit. Laps are only named on a `loop`. */
export function bestLine(
  finishSeconds: number | null,
  previousBest: number | null,
  isBest: boolean,
  laps: number,
  loop: boolean,
): string | null {
  if (finishSeconds === null) return null
  if (previousBest === null) return loop ? `First finish over ${formatLaps(laps)}` : 'First finish'
  if (isBest)
    return `New best · ${formatDiff(finishSeconds - previousBest)} on ${formatTime(previousBest)}`
  return `Best stays ${formatTime(previousBest)} · ${formatDiff(finishSeconds - previousBest)}`
}

export const spillName: Record<SpillKind, string> = {
  fishtail: 'Fishtail',
  spinout: 'Spinout',
  wipeout: 'Wipeout',
  flat: 'Flat tire',
  chain: 'Dropped chain',
}

export type TrapTone = 'info' | 'good' | 'bad'

/** How one Speed Trap went, over every lap it was ridden. */
export function trapLine(passes: TrapResult[]): string {
  const [first] = passes
  if (!first) return 'not reached'
  const cleared = passes.filter((r) => r.cleared).length
  // Rides saved before Spills have penalties instead.
  const penalty = passes.reduce((sum, r) => sum + (r.penaltySeconds ?? 0), 0)
  const cost = penalty > 0 ? ` · +${penalty.toFixed(1)} s` : ''
  if (passes.length === 1)
    return first.lucky
      ? `✓ Made it · ${Math.round(first.speedKmh)} km/h`
      : first.cleared
        ? '✓ Cleared'
        : `✕ ${Math.round(first.speedKmh)} km/h${first.spill ? ` · ${spillName[first.spill]}` : cost}`
  return cleared === passes.length
    ? `✓ Cleared ${cleared}×`
    : `✕ Cleared ${cleared} of ${passes.length}${cost}`
}

/** The road's height along the Route as bars from 0 to 1, with the traps' places from 0 to 1 along it. */
export function routeProfile(
  layout: RouteLayout,
  columns: number,
): { heights: number[]; traps: number[] } {
  const rise: number[] = [0]
  for (const slope of layout.slopes) rise.push(rise[rise.length - 1]! + slope * layout.stepMeters)
  const low = Math.min(...rise)
  const span = Math.max(1, Math.max(...rise) - low)
  const heights = Array.from({ length: columns }, (_, i) => {
    const at = Math.min(
      rise.length - 1,
      Math.round((i / Math.max(1, columns - 1)) * (rise.length - 1)),
    )
    return (rise[at]! - low) / span
  })
  return {
    heights,
    traps: layout.traps.map((t) => Math.min(1, Math.max(0, t.cornerMeters / layout.lengthMeters))),
  }
}
