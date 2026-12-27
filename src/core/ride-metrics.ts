import type { RideSecond } from './ride-seconds'

export const peakSeconds = [5, 15, 60, 300, 600, 1200] as const
export type PeakSeconds = (typeof peakSeconds)[number]
export type Peaks = Partial<Record<PeakSeconds, number>>
export type RideNumbers = {
  ridingSeconds: number
  averageWatts: number
  weightedWatts: number | null // null under 600 s
  intensity: number | null // a share: 0.9 is 90%
  load: number | null
  workKj: number
  zoneSeconds: [number, number, number, number, number, number]
}
/** More than this is a sensor spike, which would set a best nobody could beat. */
export const maxCountedWatts = 2500

/** Lower limits of zones 2 to 6, in percent of FTP. */
const zoneStarts = [55, 75, 90, 105, 120]
const weightedWindowSeconds = 30
const minimumWeightedSeconds = 600

/** Calls `visit` with the total of each `seconds`-long window of watts that has no break or missing reading. */
function eachWindow(rows: readonly RideSecond[], seconds: number, visit: (sum: number) => void) {
  let length = 0
  let sum = 0
  rows.forEach((row, i) => {
    if (row.broken || row.watts === null) {
      length = 0
      sum = 0
    }
    if (row.watts === null) return
    sum += row.watts
    if (++length > seconds) sum -= rows[i - seconds]!.watts!
    if (length >= seconds) visit(sum)
  })
}

function weighted(rows: readonly RideSecond[]): number | null {
  if (rows.length < minimumWeightedSeconds) return null
  let fourths = 0
  let windows = 0
  eachWindow(rows, weightedWindowSeconds, (sum) => {
    fourths += (sum / weightedWindowSeconds) ** 4
    windows++
  })
  return windows ? Math.round((fourths / windows) ** 0.25) : null
}

export function rideNumbers(rows: readonly RideSecond[], ftp: number): RideNumbers | null {
  const zoneSeconds: RideNumbers['zoneSeconds'] = [0, 0, 0, 0, 0, 0]
  let joules = 0
  let counted = 0
  for (const { watts } of rows) {
    if (watts === null) continue
    joules += watts
    counted++
    // Whole numbers on both sides, so a reading exactly on a limit lands above it.
    zoneSeconds[zoneStarts.filter((start) => watts * 100 >= start * ftp).length]!++
  }
  if (!counted) return null
  const weightedWatts = weighted(rows)
  const intensity = weightedWatts === null ? null : weightedWatts / ftp
  return {
    ridingSeconds: rows.length,
    averageWatts: Math.round(joules / counted),
    weightedWatts,
    intensity,
    load: intensity === null ? null : (rows.length / 3600) * intensity ** 2 * 100,
    workKj: joules / 1000,
    zoneSeconds,
  }
}

/** The best average at each duration, for the power curve. */
export function powerCurve(
  rows: readonly RideSecond[],
  durations: readonly number[],
): (number | null)[] {
  return durations.map((seconds) => {
    let best: number | null = null
    eachWindow(rows, seconds, (sum) => {
      best = Math.max(best ?? 0, sum)
    })
    return best === null ? null : Math.round(best / seconds)
  })
}

export function powerPeaks(rows: readonly RideSecond[]): Peaks {
  const peaks: Peaks = {}
  powerCurve(rows, peakSeconds).forEach((watts, i) => {
    if (watts !== null) peaks[peakSeconds[i]!] = watts
  })
  return peaks
}

export function averageOf(
  rows: readonly RideSecond[],
  field: 'watts' | 'heartRateBpm',
  from = 0,
  to = Infinity,
): number | null {
  let sum = 0
  let count = 0
  for (const row of rows) {
    const value = row[field]
    if (value === null || row.t < from || row.t >= to) continue
    sum += value
    count++
  }
  return count ? Math.round(sum / count) : null
}
