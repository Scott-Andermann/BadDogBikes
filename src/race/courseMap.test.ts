import { buildCourseMap, gradeTint } from './courseMap'
import { layouts } from './layouts'
import { startTrack } from './trackProgress'

const layout = layouts.furnace
const map = buildCourseMap('furnace', layout, 184, 120, 44)

it('places the rider at the checkered line at the start of each lap', () => {
  expect(map.rider(startTrack()).map).toEqual(map.start)
  expect(map.rider({ ...startTrack(), dogMeters: layout.lapMeters })).toEqual(map.rider(startTrack()))
})

it('moves the rider onto a Shortcut only between its entry and exit', () => {
  const index = 0
  const cut = layout.shortcuts[index]!
  const lane = { index, entryAbs: layout.lapMeters + cut.entryMeters, exitAbs: layout.lapMeters + cut.exitMeters }
  const before = { ...startTrack(), dogMeters: lane.entryAbs - 1 }
  const middle = { ...startTrack(), dogMeters: (lane.entryAbs + lane.exitAbs) / 2 }
  const after = { ...startTrack(), dogMeters: lane.exitAbs }
  expect(map.rider({ ...before, lane })).toEqual(map.rider(before))
  const p = map.rider({ ...middle, lane })
  const q = map.rider(middle)
  expect(Math.hypot(p.map.x - q.map.x, p.map.y - q.map.y)).toBeGreaterThan(1)
  expect(p.profile.x).toBe(q.profile.x)
  expect(p.profile.y).toBeLessThan(q.profile.y)
  expect(map.rider({ ...after, lane })).toEqual(map.rider(after))
})

it('uses the same signed grade colors on the map and the elevation profile', () => {
  const tints = map.segments.map(({ tint }) => tint)
  expect(tints).toContain('rgb(105, 225, 146)')
  expect(new Set(tints).size).toBeGreaterThan(5)
  expect(map.profile.map(({ tint }) => tint)).toEqual(tints)
})

it('reaches full blue and red at minus and plus 15 percent for every course', () => {
  expect(gradeTint(-0.15)).toBe('rgb(86, 160, 255)')
  expect(gradeTint(-0.20)).toBe(gradeTint(-0.15))
  expect(gradeTint(-0.08)).not.toBe(gradeTint(-0.15))
  expect(gradeTint(0.12)).not.toBe(gradeTint(0.15))
  expect(gradeTint(0.15)).toBe('rgb(255, 95, 106)')
  expect(gradeTint(0.20)).toBe(gradeTint(0.15))
})
