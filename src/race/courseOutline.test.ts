import { courseOutline } from './courseOutline'
import { layouts } from './layouts'
import { buildCourseMap } from './courseMap'
import { routes } from './routes'

it('draws a track the same way round as the map in the Ride HUD', () => {
  const { points } = courseOutline('violet-heights')
  const hud = buildCourseMap('violet-heights', layouts['violet-heights'], 400, 400, 44)
  const turning = (p: { x: number; y: number }[]) => Math.sign(p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length]!
    return sum + a.x * b.y - b.x * a.y
  }, 0))
  const lap = Math.ceil(layouts['violet-heights'].lapMeters / 50)
  expect(turning(points)).toBe(turning(hud.segments.slice(0, lap).map(({ from }) => from)))
  const [a, b] = [points[0]!, points[1]!]
  const ahead = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2
  expect(Math.cos(ahead - hud.finishAngle)).toBeGreaterThan(0.95)
})

it('has the shape of every Route, joined up only if it is a loop', () => {
  expect(routes.length).toBeGreaterThan(0)
  for (const route of routes) {
    const { points, closed } = courseOutline(route.id as `route-${string}`)
    expect(closed).toBe(route.loop === true)
    expect(Math.max(...points.map(({ x, y }) => Math.hypot(x, y)))).toBeCloseTo(1)
  }
})
