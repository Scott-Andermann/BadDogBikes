// The arithmetic behind the charts, free of React so it can be tested.
export type Point = { x: number; y: number | null }
type Pixel = { x: number; y: number }

const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length

/** At most `most` points, each the mean of its bucket. A bucket of nulls stays null, so the line breaks. */
export function thin(points: readonly Point[], most: number): Point[] {
  if (points.length <= most) return [...points]
  return Array.from({ length: most }, (_, i) => {
    const bucket = points.slice(
      Math.floor((i * points.length) / most),
      Math.floor(((i + 1) * points.length) / most),
    )
    const ys = bucket.flatMap((point) => (point.y === null ? [] : [point.y]))
    return { x: mean(bucket.map((point) => point.x)), y: ys.length ? mean(ys) : null }
  })
}

/** Round numbers from `min` to `max`, about `count` of them. */
export function ticks(min: number, max: number, count: number): number[] {
  if (!(max >= min) || !Number.isFinite(max - min)) return []
  if (max === min) return [min]
  const rough = (max - min) / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = power * [1, 2, 5, 10].find((n) => n * power >= rough)!
  const out: number[] = []
  // The slack and the rounding keep float error from dropping or smudging a tick.
  for (let i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9; i++)
    out.push(Number((i * step).toPrecision(12)))
  return out
}

/** The point with a value closest to `x`. */
export function nearest(points: readonly Point[], x: number): Point | null {
  let best: Point | null = null
  for (const point of points)
    if (point.y !== null && (!best || Math.abs(point.x - x) < Math.abs(best.x - x))) best = point
  return best
}

/** A pixel line cut into dashes. The pattern runs on through joints, however short the parts. */
export function dashes(line: readonly Pixel[], on: number, off: number): [Pixel, Pixel][] {
  const out: [Pixel, Pixel][] = []
  let travelled = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!
    const b = line[i]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const at = (d: number): Pixel => ({
      x: a.x + ((b.x - a.x) * d) / length,
      y: a.y + ((b.y - a.y) * d) / length,
    })
    for (let d = 0; d < length - 1e-6;) {
      const phase = (travelled + d) % (on + off)
      const inDash = phase < on - 1e-6
      const next = Math.min(length, d + (inDash ? on : on + off) - phase)
      if (inDash) out.push([at(d), at(next)])
      d = next
    }
    travelled += length
  }
  return out
}

export const labelHeight = 14
export type LabelBox = { left: number; top: number; width: number }

/**
 * Where each mark's label goes: beside its dot, inside the chart, and clear of the dots and the
 * labels before it where there's room.
 */
export function placeLabels(
  marks: readonly (Pixel & { label: string })[],
  width: number,
  height: number,
): LabelBox[] {
  const within = (value: number, max: number) => Math.max(0, Math.min(value, max))
  const placed: LabelBox[] = []
  const dots = marks.map(({ x, y }) => ({ left: x - 5, top: y - 5, width: 10, height: 10 }))
  for (const { x, y, label } of marks) {
    // An estimate for 11 pt bold: React Native can't measure text before drawing it.
    const boxWidth = Math.min(width, label.length * 7 + 4)
    const box = (left: number, top: number): LabelBox => ({
      left: within(left, width - boxWidth),
      top: within(top, height - labelHeight),
      width: boxWidth,
    })
    const centred = x - boxWidth / 2
    const above = y - labelHeight - 6
    const candidates = [
      box(centred, above),
      box(centred, y + 6),
      box(x + 8, y - labelHeight / 2),
      box(x - boxWidth - 8, y - labelHeight / 2),
      ...[1, 2, 3, 4].flatMap((row) => [
        box(centred, above - row * labelHeight),
        box(centred, y + 6 + row * labelHeight),
      ]),
    ]
    const free = (a: LabelBox) =>
      [...dots, ...placed.map((b) => ({ ...b, height: labelHeight }))].every(
        (b) =>
          a.left >= b.left + b.width ||
          b.left >= a.left + a.width ||
          a.top >= b.top + b.height ||
          b.top >= a.top + labelHeight,
      )
    placed.push(candidates.find(free) ?? candidates[0]!)
  }
  return placed
}
