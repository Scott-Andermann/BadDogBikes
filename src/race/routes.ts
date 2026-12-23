import { routeLayouts, routeLines } from './routes.generated'

/** Meters along the Route. On a loop, a zone may begin before the line (negative) and a corner may end past it. */
export type SpeedTrap = { id: string; brakeMeters: number; cornerMeters: number; exitMeters: number; targetKmh: number }

/** One imported road, from `layout.json`. `slopes` holds the average rise over run for each `stepMeters`. */
export type RouteLayout = {
  id: string
  name: string
  /** Ends where it starts, so it can be ridden for several laps. */
  loop?: boolean
  /** One lap of a loop. */
  lengthMeters: number
  widthMeters?: number
  widthSections?: { fromMeters: number; toMeters: number; widthMeters: number }[]
  climbMeters: number
  stepMeters: number
  slopes: number[]
  traps: SpeedTrap[]
}

const lines: Record<string, { widthMeters?: number } | undefined> = routeLines
export const routes: RouteLayout[] = routeLayouts.map((layout) => ({
  ...layout,
  widthMeters: lines[layout.id]?.widthMeters,
}))

export const routeById = (id: string): RouteLayout | undefined => routes.find((r) => r.id === id)

const mostLaps = 20
const mostMeters = 100_000

/** How many laps a rider can choose: one, unless the Route is a loop. */
export const maxLaps = (r: RouteLayout): number =>
  r.loop ? Math.max(1, Math.min(mostLaps, Math.floor(mostMeters / r.lengthMeters))) : 1
