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
