import { routes } from '../race/routes'
import { routeLines } from '../race/routes.generated'
import { raceCourse, raceLaps } from './raceCourse'

it('uses full-course distance and uphill gain for one lap of the selected track', () => {
  expect(raceCourse('furnace')).toMatchObject({ lapMeters: 8003.44, climbMeters: 0 })
  expect(raceCourse('route-sizzle').lapMeters).toBeCloseTo(1475.84)
  expect(raceCourse('route-sizzle').climbMeters).toBeCloseTo(24.57)
})

it('accepts whole lap counts above the old limit on loops and clamps point-to-point routes to one', () => {
  expect(raceLaps(raceCourse('furnace'), '125')).toBe(125)
  expect(raceLaps(raceCourse('route-sizzle'), '125')).toBe(125)
  expect(raceLaps(raceCourse('route-hairpin-hill'), '125')).toBe(1)
  expect(raceLaps(raceCourse('furnace'), '0')).toBeNull()
  expect(raceLaps(raceCourse('furnace'), '2.5')).toBeNull()
})

it("shows each Route's own look, and never the city for a look without a picture", () => {
  const pictures = new Map<string, Set<unknown>>()
  for (const { id } of routes) {
    const { theme } = (routeLines as Record<string, { theme: string }>)[id]!
    pictures.set(
      theme,
      (pictures.get(theme) ?? new Set()).add(JSON.stringify(raceCourse(id as never).art)),
    )
  }
  expect([...pictures.values()].map((p) => p.size)).toEqual([...pictures].map(() => 1))
  expect(new Set([...pictures.values()].flatMap((p) => [...p])).size).toBe(pictures.size)
})
