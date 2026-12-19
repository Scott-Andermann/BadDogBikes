import { routeLayouts } from './routes.generated'

export type SpeedTrap = { id: string; brakeMeters: number; cornerMeters: number; exitMeters: number; targetKmh: number }

/** One imported road, from `layout.json`. `slopes` holds the average rise over run for each `stepMeters`. */
export type RouteLayout = {
  id: string
  name: string
  lengthMeters: number
  climbMeters: number
  stepMeters: number
  slopes: number[]
  traps: SpeedTrap[]
}

export const routes: RouteLayout[] = routeLayouts

export const routeById = (id: string): RouteLayout | undefined => routes.find((r) => r.id === id)
