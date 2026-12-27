import { routeById } from '../race/routes'
import { startRoute, type RouteState } from './routeSim'
import { nearingCorner } from './speedTraps'
import { spillFor } from './spill'

const layout = routeById('route-crit')!
const corner = layout.traps[1]!.cornerMeters
const at = (meters: number, traps: Partial<RouteState['traps']> = {}): RouteState => {
  const start = startRoute(layout, { ftp: 250, riderKg: 75 })
  return { ...start, meters, speed: 15, traps: { ...start.traps, next: 1, ...traps } }
}

it('is true on the way into a corner, and false on open road or during a Spill', () => {
  expect(nearingCorner(at(corner - 30))).toBe(true)
  expect(nearingCorner(at(corner - 300))).toBe(false)
  expect(nearingCorner(at(corner - 30, { spill: spillFor(0, 50, 33) }))).toBe(false)
})
