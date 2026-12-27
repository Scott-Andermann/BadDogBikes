import { buildCourseMap, gradeTint } from './courseMap'
import { layouts } from './layouts'
import type { RaceTrackId } from './protocol'
import { routes } from './routes'
import { startTrack } from './trackProgress'

const layout = layouts.furnace
const map = buildCourseMap('furnace', true, 184, 120, 44)!
const raceMap = (id: RaceTrackId) => buildCourseMap(id, false, 184, 120, 44)!
const at = (dogMeters: number) => ({ dogMeters, lane: null })

it('places the rider at the checkered line at the start of each lap', () => {
  expect(map.rider(startTrack()).map).toEqual({ x: map.checkered[0]!.x, y: map.checkered[0]!.y })
  expect(map.rider({ ...startTrack(), dogMeters: layout.lapMeters })).toEqual(
    map.rider(startTrack()),
  )
})

it('moves the rider onto a Shortcut only between its entry and exit', () => {
  const index = 2
  const cut = layout.shortcuts[index]!
  const lane = {
    index,
    entryAbs: layout.lapMeters + cut.entryMeters,
    exitAbs: layout.lapMeters + cut.exitMeters,
  }
  const before = { ...startTrack(), dogMeters: lane.entryAbs - 1 }
  const middle = { ...startTrack(), dogMeters: (lane.entryAbs + lane.exitAbs) / 2 }
  const after = { ...startTrack(), dogMeters: lane.exitAbs }
  expect(map.rider({ ...before, lane })).toEqual(map.rider(before))
  const p = map.rider({ ...middle, lane })
  const q = map.rider(middle)
  expect(Math.hypot(p.map.x - q.map.x, p.map.y - q.map.y)).toBeGreaterThan(1)
  expect(p.profile.x).toBe(q.profile.x)
  expect(p.profile.y).toBeLessThan(q.profile.y)
  expect(
    [map.rider({ ...before, lane }), p, q, map.rider({ ...after, lane })].map(
      ({ shortcut }) => shortcut,
    ),
  ).toEqual([null, index, null, null])
  const hill = map.profile.shortcuts[index]!
  expect(p.profile.x).toBeGreaterThan(hill[0]!.from.x)
  expect(p.profile.x).toBeLessThan(hill.at(-1)!.to.x)
  expect(map.rider({ ...after, lane })).toEqual(map.rider(after))
})

it('runs every loop Route again each lap, and stops at the finish of any other Route', () => {
  for (const route of routes) {
    const course = raceMap(route.id as RaceTrackId)
    const { lengthMeters } = route
    const [start, finish] = [course.rider(at(0)), course.rider(at(lengthMeters - 0.01))]
    expect(finish.profile.x - start.profile.x).toBeCloseTo(160, 1)
    expect(course.rider(at(-3))).toEqual(start)
    const past = course.rider(at(lengthMeters * 1.5))
    if (route.loop) {
      expect(past.profile.x).toBeCloseTo(course.rider(at(lengthMeters / 2)).profile.x, 5)
      expect(course.checkered).toHaveLength(1)
    } else {
      expect(past.profile.x).toBeCloseTo(finish.profile.x, 1)
      expect(course.checkered[1]!.x).toBeCloseTo(past.map.x, 5)
    }
  }
  // Both kinds have to be in the catalog for the checks above to mean anything.
  expect(new Set(routes.map((route) => !!route.loop))).toEqual(new Set([true, false]))
})

it('leaves Shortcuts out where they cannot be ridden', () => {
  expect(raceMap('furnace').profile.shortcuts).toEqual([])
  expect(new Set(raceMap('furnace').segments.map(({ tint }) => tint))).toEqual(
    new Set([gradeTint(0)]),
  )
})

it('uses the same signed grade colors on the map and the elevation profile', () => {
  const tints = map.segments.map(({ tint }) => tint)
  expect(tints).toContain('rgb(105, 225, 146)')
  expect(new Set(tints).size).toBeGreaterThan(5)
  expect([map.profile.main, ...map.profile.shortcuts].flat().map(({ tint }) => tint)).toEqual(tints)
})

it('reaches full blue and red at minus and plus 15 percent for every course', () => {
  expect(gradeTint(-0.15)).toBe('rgb(86, 160, 255)')
  expect(gradeTint(-0.2)).toBe(gradeTint(-0.15))
  expect(gradeTint(-0.08)).not.toBe(gradeTint(-0.15))
  expect(gradeTint(0.12)).not.toBe(gradeTint(0.15))
  expect(gradeTint(0.15)).toBe('rgb(255, 95, 106)')
  expect(gradeTint(0.2)).toBe(gradeTint(0.15))
})
