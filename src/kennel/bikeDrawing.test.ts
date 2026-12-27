import { drawTarget, segments } from './bikeDrawing'

test('the pen draws without a gap from the wheels to the end', () => {
  const pen = segments.filter((s) => !s.wheel)
  expect(pen[0]!.start).toBeCloseTo(0.18)
  pen.slice(1).forEach((s, i) => expect(s.start).toBeCloseTo(pen[i]!.end))
  expect(pen[pen.length - 1]!.end).toBeCloseTo(1)
})

test('the drawing follows the web download, and runs on a clock when there is no share', () => {
  expect(drawTarget(false)).toEqual({ to: 1, ms: 3000 })
  expect(drawTarget(true, { share: 0.4, done: false })).toEqual({ to: 0.4, ms: 400 })
  expect(drawTarget(true, { share: 0.97, done: true })).toEqual({ to: 1, ms: 400 })
  expect(drawTarget(true, { share: null, done: false })).toEqual({ to: 1, ms: 8000 })
  expect(drawTarget(true)).toEqual({ to: 1, ms: 8000 })
})
