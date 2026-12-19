import { buildCourseMap, gradeTint } from './courseMap'
import { layouts } from './layouts'
import { startTrack } from './trackProgress'

const layout = layouts.furnace
const map = buildCourseMap('furnace', layout, 184, 120)

it('places the rider at the checkered line at the start of each lap', () => {
  expect(map.rider(startTrack())).toEqual(map.start)
  expect(map.rider({ ...startTrack(), dogMeters: layout.lapMeters })).toEqual(map.start)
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
  expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(1)
  expect(map.rider({ ...after, lane })).toEqual(map.rider(after))
})

it('shows flat roads and signed grades on the authored course', () => {
  const tints = new Set(map.segments.map(({ tint }) => tint))
  expect(tints.has('rgb(105, 225, 146)')).toBe(true)
  expect(tints.has('rgb(86, 160, 255)')).toBe(true)
  expect(tints.has('rgb(255, 95, 106)')).toBe(true)
  expect(gradeTint(0.06)).toBe('rgb(255, 191, 84)')
})
