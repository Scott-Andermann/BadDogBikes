import blueHour from '../../assets/runtime/track-blue-hour/v1/racing-line.json'
import furnace from '../../assets/runtime/track-furnace/v4/racing-line.json'
import violetHeights from '../../assets/runtime/track-violet-heights/v1/racing-line.json'
import { layouts, type TrackId } from './layouts'
import type { RaceTrackId } from './protocol'
import { routeLines } from './routes.generated'
import type { TrackState } from './trackProgress'

/** The shape of one lap, or of a whole Route that is not a loop. */
type Line = { closed: boolean; points: number[][]; shortcuts: { points: number[][] }[] }
const trackLines: Record<TrackId, Line> = {
  furnace,
  'blue-hour': blueHour,
  'violet-heights': violetHeights,
}
const lines: Record<string, Line | undefined> = { ...routeLines, ...trackLines }

type Point = { x: number; y: number; height: number; meters: number; run: number }
type Path = { points: Point[]; length: number }
export type MapPoint = Pick<Point, 'x' | 'y'>
export type MapSegment = { from: MapPoint; to: MapPoint; tint: string }

const gradeStops = [
  { grade: -0.15, rgb: [86, 160, 255] },
  { grade: 0, rgb: [105, 225, 146] },
  { grade: 0.05, rgb: [255, 227, 94] },
  { grade: 0.1, rgb: [255, 155, 74] },
  { grade: 0.15, rgb: [255, 95, 106] },
]

export function gradeTint(grade: number): string {
  const upper = gradeStops.findIndex((stop) => grade <= stop.grade)
  if (upper <= 0) {
    const edge = gradeStops[upper === 0 ? 0 : gradeStops.length - 1]!
    return `rgb(${edge.rgb.join(', ')})`
  }
  const a = gradeStops[upper - 1]!
  const b = gradeStops[upper]!
  const t = (grade - a.grade) / (b.grade - a.grade)
  return `rgb(${a.rgb.map((channel, i) => Math.round(channel + (b.rgb[i]! - channel) * t)).join(', ')})`
}

function measure(raw: number[][], closed: boolean): Path {
  const vertices = closed ? [...raw, raw[0]!] : raw
  const points: Point[] = []
  let meters = 0
  let run = 0
  for (const [x, y, height] of vertices) {
    const previous = points.at(-1)
    if (previous) {
      const horizontal = Math.hypot(x! - previous.x, y! - previous.y)
      meters += Math.hypot(horizontal, height! - previous.height)
      run += horizontal
    }
    points.push({ x: x!, y: y!, height: height!, meters, run })
  }
  return { points, length: meters }
}

function pointAt({ points, length }: Path, fraction: number): Point {
  const meters = fraction * length
  let lo = 0
  let hi = points.length - 1
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (points[mid]!.meters <= meters) lo = mid
    else hi = mid
  }
  const a = points[lo]!
  const b = points[hi]!
  const t = b.meters > a.meters ? (meters - a.meters) / (b.meters - a.meters) : 0
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    height: a.height + (b.height - a.height) * t,
    run: a.run + (b.run - a.run) * t,
    meters,
  }
}

/** `withShortcuts` is for a Ride: a Race and a Route Ride stay on the main road. Null for a course with no drawn line. */
export function buildCourseMap(
  id: RaceTrackId,
  withShortcuts: boolean,
  width: number,
  height: number,
  profileHeight: number,
) {
  const line = lines[id]
  if (!line) return null
  const main = measure(line.points, line.closed)
  const lapLength = layouts[id as TrackId]?.lapMeters ?? main.length
  const cuts = withShortcuts ? (layouts[id as TrackId]?.shortcuts ?? []) : []
  const shortcuts = cuts.map((_, i) => measure(line.shortcuts[i]!.points, false))
  const bounds = [main, ...shortcuts].flatMap((path) => path.points)
  const minX = Math.min(...bounds.map(({ x }) => x))
  const maxX = Math.max(...bounds.map(({ x }) => x))
  const minY = Math.min(...bounds.map(({ y }) => y))
  const maxY = Math.max(...bounds.map(({ y }) => y))
  const scale = Math.min((width - 24) / (maxX - minX), (height - 24) / (maxY - minY))
  const project = ({ x, y }: MapPoint): MapPoint => ({
    x: width / 2 + (x - (minX + maxX) / 2) * scale,
    y: height / 2 - (y - (minY + maxY) / 2) * scale,
  })

  const minHeight = Math.min(...bounds.map((point) => point.height))
  const maxHeight = Math.max(...bounds.map((point) => point.height))
  const heightRange = Math.max(1, maxHeight - minHeight)
  const elevation = (meters: number, altitude: number): MapPoint => ({
    x: 12 + (meters / lapLength) * (width - 24),
    y: profileHeight - 7 - ((altitude - minHeight) / heightRange) * (profileHeight - 14),
  })

  const segments: MapSegment[] = []
  /** The main road, then each Shortcut in layout order. */
  const profiles: MapSegment[][] = []
  for (const [index, path] of [main, ...shortcuts].entries()) {
    const cut = cuts[index - 1]
    const entry = cut?.entryMeters ?? 0
    const exit = cut?.exitMeters ?? lapLength
    const profilePoint = (point: Point) =>
      elevation(entry + ((exit - entry) * point.meters) / path.length, point.height)
    // Sample the authored line by distance to keep the HUD's view count bounded.
    const count =
      path === main ? Math.min(160, Math.ceil(path.length / 10)) : Math.ceil(path.length / 20)
    const profile: MapSegment[] = []
    let from = pointAt(path, 0)
    for (let i = 1; i <= count; i++) {
      const to = pointAt(path, i / count)
      const grade = (to.height - from.height) / (to.run - from.run)
      const tint = gradeTint(grade)
      segments.push({ from: project(from), to: project(to), tint })
      profile.push({ from: profilePoint(from), to: profilePoint(to), tint })
      from = to
    }
    profiles.push(profile)
  }

  const checkeredAt = (at: number, before: number, after: number) => {
    const a = project(pointAt(main, before))
    const b = project(pointAt(main, after))
    return { ...project(pointAt(main, at)), angle: Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2 }
  }
  const start = checkeredAt(0, 0, 0.001)

  return {
    segments,
    profile: { main: profiles[0]!, shortcuts: profiles.slice(1) },
    /** One line on a lap. A Route that is not a loop starts and finishes in different places. */
    checkered: line.closed ? [start] : [start, checkeredAt(1, 0.999, 1)],
    rider({ dogMeters, lane }: Pick<TrackState, 'dogMeters' | 'lane'>) {
      // A Race lines up behind the start, at negative meters.
      const ridden = Math.max(0, dogMeters)
      const lapMeters = line.closed ? ridden % lapLength : Math.min(ridden, lapLength)
      let point: Point
      let shortcut: number | null = null
      if (lane && dogMeters >= lane.entryAbs && dogMeters < lane.exitAbs) {
        const progress = (dogMeters - lane.entryAbs) / (lane.exitAbs - lane.entryAbs)
        point = pointAt(shortcuts[lane.index]!, progress)
        shortcut = lane.index
      } else {
        point = pointAt(main, lapMeters / lapLength)
      }
      return { map: project(point), profile: elevation(lapMeters, point.height), shortcut }
    },
  }
}
