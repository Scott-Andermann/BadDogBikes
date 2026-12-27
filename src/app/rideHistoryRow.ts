// Plain words for one Ride history row, apart from the view so they can be tested.
import { ordinal } from '../racing/raceDisplay'
import { raceCourses } from './raceCourse'
import type { RideEntry } from './rideHistory'
import { formatLaps, formatTime } from './routeFormat'

/** Names are looked up now, so a Route or track that has since been removed gets a stand-in instead of a crash. */
const courseName = (id: string): string =>
  raceCourses.find((c) => c.id === id)?.name ?? 'Removed course'

export function describeRide(entry: RideEntry): { title: string; outcome: string } {
  switch (entry.kind) {
    case 'training':
      return {
        title: `${entry.rideType} Ride · Depth ${entry.depth}`,
        outcome: entry.forfeited
          ? 'Forfeited'
          : `${entry.bossWon ? 'Boss beaten · ' : ''}${entry.passes}/${entry.challenges} Passes`,
      }
    case 'race': {
      const level = entry.summary?.race.difficulty
      const place = entry.finished ? `${ordinal(entry.place)} of ${entry.fieldSize}` : 'Left early'
      return {
        title: `Race · ${entry.summary?.courseName ?? courseName(entry.course)} · ${formatLaps(entry.laps)}`,
        outcome: level === undefined ? place : `${place} · Difficulty ${level}`,
      }
    }
    case 'route': {
      const trial = entry.summary?.end.result.timeTrial
      if (trial)
        return {
          title: `Time Trial · ${entry.summary!.layout.name} · ${formatLaps(entry.laps)}`,
          outcome: trial.finished
            ? `Best lap ${formatTime(Math.min(...(entry.summary!.end.result.lapTimes ?? [])))}`
            : 'Forfeited',
        }
      return {
        title: `Route Ride · ${entry.summary?.layout.name ?? courseName(entry.routeId)} · ${formatLaps(entry.laps)}`,
        outcome:
          entry.finishSeconds === null
            ? 'Forfeited'
            : `${formatTime(entry.finishSeconds)}${entry.isBest ? ' · best' : ''}`,
      }
    }
    case 'ramp':
      return {
        title: 'Ramp Test',
        outcome: entry.ftp === null ? 'No FTP measured' : `FTP ${entry.ftp} W`,
      }
  }
}

export const formatMinutes = (minutes: number): string =>
  minutes < 1 ? '<1 min' : `${Math.round(minutes)} min`
