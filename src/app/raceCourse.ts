// Every road a Race can be held on: the Region tracks, and the imported Routes with their hills and Speed Traps.
import { color, regions } from '../design/theme'
import { layouts, type TrackId } from '../race/layouts'
import type { RaceTrackId } from '../race/protocol'
import { maxLaps, routeById, routes, type RouteLayout } from '../race/routes'
import { track } from '../race/trackProgress'
import { lapSeconds } from '../racing/routeRace'

export type RaceCourse = {
  id: RaceTrackId
  name: string
  accent: string
  lapMeters: number
  lapChoices: number[]
  /** Null on a Region track. */
  route: RouteLayout | null
}

const looks: Record<TrackId, { name: string; accent: string }> = { furnace: regions.Threshold, 'blue-hour': regions.Endurance, 'violet-heights': regions['VO2 Max'] }

const routeCourse = (route: RouteLayout): RaceCourse => ({
  id: route.id as RaceTrackId,
  name: route.name,
  accent: color.text,
  lapMeters: route.lengthMeters,
  // Loops are often shorter than a Region track's 8 km lap, so they offer more of them.
  lapChoices: [1, 3, 5, 10].filter((laps) => laps <= maxLaps(route)),
  route,
})

export const trackCourses: RaceCourse[] = (Object.keys(looks) as TrackId[]).map((id) => ({
  id, ...looks[id], lapMeters: layouts[id].lapMeters, lapChoices: [1, 2, 3, 5], route: null,
}))
export const routeCourses: RaceCourse[] = routes.map(routeCourse)

export function raceCourse(id: RaceTrackId): RaceCourse {
  const route = routeById(id)
  return route ? routeCourse(route) : (trackCourses.find((c) => c.id === id) ?? trackCourses[0]!)
}

/** About how long a Race takes, in minutes. */
export const raceMinutes = (course: RaceCourse, laps: number, rider: { ftp: number; riderKg: number }): number =>
  (laps * (course.route ? lapSeconds({ layout: course.route, ...rider }) : course.lapMeters / track.metersPerSecond)) / 60
