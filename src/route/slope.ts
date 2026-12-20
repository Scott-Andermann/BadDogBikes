import type { RouteLayout } from '../race/routes'

/** The true slope (rise over run) at a distance. Past the end a loop starts over; other Routes hold the last one. */
export function routeSlope(layout: RouteLayout, meters: number): number {
  const here = layout.loop ? meters % layout.lengthMeters : meters
  const i = Math.min(layout.slopes.length - 1, Math.max(0, Math.floor(here / layout.stepMeters)))
  return layout.slopes[i] ?? 0
}
