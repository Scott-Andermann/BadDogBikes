import type { RouteLayout } from '../race/routes'

/** The true slope (rise over run) at a distance. Past the end a loop starts over; other Routes hold the last one. */
export function routeSlope(layout: RouteLayout, meters: number): number {
  const here = layout.loop ? meters % layout.lengthMeters : meters
  const i = Math.min(layout.slopes.length - 1, Math.max(0, Math.floor(here / layout.stepMeters)))
  return layout.slopes[i] ?? 0
}

/** Each layout's height at the start of every step, summed once. */
const heights = new WeakMap<RouteLayout, number[]>()

/** Meters above the start at a distance. A loop starts over; other Routes hold the height they end at. */
export function routeElevation(layout: RouteLayout, meters: number): number {
  let sums = heights.get(layout)
  if (!sums) {
    sums = [0]
    for (const slope of layout.slopes) sums.push(sums[sums.length - 1]! + slope * layout.stepMeters)
    heights.set(layout, sums)
  }
  const around = layout.loop ? meters % layout.lengthMeters : meters
  const here = Math.min(layout.slopes.length * layout.stepMeters, Math.max(0, around))
  const i = Math.min(layout.slopes.length - 1, Math.floor(here / layout.stepMeters))
  return (sums[i] ?? 0) + (layout.slopes[i] ?? 0) * (here - i * layout.stepMeters)
}
