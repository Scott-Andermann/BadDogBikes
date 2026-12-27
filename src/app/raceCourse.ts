// Every road a Race can be held on: the Region tracks, and the imported Routes with their hills and Speed Traps.
import { art } from '../design/art'
import { color, regions } from '../design/theme'
import { layouts, type TrackId } from '../race/layouts'
import type { RaceTrackId } from '../race/protocol'
import { routeById, routes, type RouteLayout } from '../race/routes'
import { routeLines } from '../race/routes.generated'
import { track } from '../race/trackProgress'
import { lapSeconds } from '../racing/routeRace'

export type RaceCourse = {
  id: RaceTrackId
  name: string
  accent: string
  /** What its scenery looks like. */
  art: number
  lapMeters: number
  widthMeters: number
  /** Meters climbed in one lap. */
  climbMeters: number
  /** One on a Route that isn't a loop. */
  maxLaps: number
  /** Null on a Region track. */
  route: RouteLayout | null
}

const looks: Record<TrackId, { name: string; accent: string; art: number }> = {
  furnace: { ...regions.Threshold, art: art.regionThreshold },
  'blue-hour': { ...regions.Endurance, art: art.regionEndurance },
  'violet-heights': { ...regions['VO2 Max'], art: art.regionVO2 },
}

/** By the look in a Route's `racing-line.json`, which is also what Unity draws. */
const routeArt: Record<string, number | undefined> = {
  'blue-hour': art.regionEndurance,
  'drive-in': art.driveIn,
  'low-tide': art.lowTide,
  hothouse: art.hothouse,
  'race-night': art.raceNight,
  rainforest: art.rainforest,
}
const lines: Record<string, { theme: string } | undefined> = routeLines

const routeCourse = (route: RouteLayout): RaceCourse => ({
  id: route.id as RaceTrackId,
  name: route.name,
  accent: color.text,
  art: routeArt[lines[route.id]?.theme ?? ''] ?? art.regionEndurance,
  lapMeters: route.lengthMeters,
  widthMeters: route.widthMeters ?? 0,
  climbMeters: route.climbMeters,
  maxLaps: route.loop ? Number.MAX_SAFE_INTEGER : 1,
  route,
})

const trackCourses: RaceCourse[] = (Object.keys(looks) as TrackId[]).map((id) => ({
  id,
  ...looks[id],
  lapMeters: layouts[id].lapMeters,
  widthMeters: 12,
  climbMeters: 0, // only their Shortcuts have hills, and a Race doesn't use those
  maxLaps: Number.MAX_SAFE_INTEGER,
  route: null,
}))
export const raceCourses: RaceCourse[] = [...trackCourses, ...routes.map(routeCourse)]

export function raceCourse(id: RaceTrackId): RaceCourse {
  const route = routeById(id)
  return route ? routeCourse(route) : (trackCourses.find((c) => c.id === id) ?? trackCourses[0]!)
}

/** About how long a Race takes, in minutes. */
export const raceMinutes = (
  course: RaceCourse,
  laps: number,
  rider: { ftp: number; riderKg: number },
): number =>
  (laps *
    (course.route
      ? lapSeconds({ layout: course.route, ...rider })
      : course.lapMeters / track.metersPerSecond)) /
  60

export function raceLaps(course: RaceCourse, text: string): number | null {
  const laps = Number(text)
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(laps) || laps < 1) return null
  return Math.min(laps, course.maxLaps)
}
