import type { RouteLayout } from '../race/routes'

/** The true slope (rise over run) at a distance. Past the end it holds the last one. */
export function routeSlope(layout: RouteLayout, meters: number): number {
  const i = Math.min(layout.slopes.length - 1, Math.max(0, Math.floor(meters / layout.stepMeters)))
  return layout.slopes[i] ?? 0
}
