import blueHour from '../../assets/runtime/track-blue-hour/v1/racing-line.json'
import furnace from '../../assets/runtime/track-furnace/v4/racing-line.json'
import violetHeights from '../../assets/runtime/track-violet-heights/v1/racing-line.json'
import type { RaceTrackId } from './protocol'
import { routeLines } from './routes.generated'

const lines: Record<string, { closed: boolean; points: number[][] }> = {
  furnace,
  'blue-hour': blueHour,
  'violet-heights': violetHeights,
  ...routeLines,
}

export type Outline = { points: { x: number; y: number }[]; closed: boolean }

/** A course seen from above, from its start line, fitted into a circle of radius 1. `y` points down, as on screen. */
export function courseOutline(id: RaceTrackId, count = 90): Outline {
  const { points, closed } = lines[id]!
  const last = closed ? points.length : points.length - 1
  const sampled = Array.from(
    { length: count },
    (_, i) => points[Math.round((i * last) / (closed ? count : count - 1)) % points.length]!,
  )
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  const cx = middle(sampled.map((p) => p[0]!))
  const cy = middle(sampled.map((p) => p[1]!))
  const radius = Math.max(...sampled.map((p) => Math.hypot(p[0]! - cx, p[1]! - cy)))
  return {
    closed,
    points: sampled.map((p) => ({ x: (p[0]! - cx) / radius, y: (cy - p[1]!) / radius })),
  }
}
