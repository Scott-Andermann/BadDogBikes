// The Time Trial ghost: records rolling laps line to line on the Ride clock, and replays the best one. It only reads the Ride.
import type { RouteLayout } from '../race/routes'
import type { RouteState } from './routeSim'

/** `t` is seconds since the line, `meters` the distance past it, `speed` in m/s. */
export type GhostSample = { t: number; meters: number; power: number; speed: number }
export type GhostLap = { seconds: number; samples: GhostSample[] }

const sampleSeconds = 1
/** A lap longer than this is not kept, which bounds what is stored. */
export const maxLapSeconds = 3600

/**
 * Feed it each step of a Route Ride; it returns a lap on the step that completes one. The Ride's first lap is never
 * one: it starts from a standstill, or is a Time Trial's run-up.
 */
export function createLapRecorder() {
  let samples: GhostSample[] | null = null
  let startedAt = 0
  let crossedAt: number | null = null

  return {
    /** Ride-clock seconds when the last lap line was crossed, or null before the first. */
    lineAt: (): number | null => crossedAt,

    step(previous: RouteState, next: RouteState): GhostLap | null {
      const length = next.layout.lengthMeters
      let done: GhostLap | null = null
      // The next line ahead, multiplied as the finish is, so the last lap can't fall short of it by rounding.
      const line = (Math.floor(previous.meters / length) + 1) * length
      if (next.meters >= line && next.meters > previous.meters) {
        const share = (line - previous.meters) / (next.meters - previous.meters)
        const between = (from: number, to: number) => from + (to - from) * share
        const at = between(previous.seconds, next.seconds)
        const power = between(previous.power, next.power)
        const speed = between(previous.speed, next.speed)
        const seconds = at - startedAt
        if (samples && seconds <= maxLapSeconds)
          done = { seconds, samples: [...samples, { t: seconds, meters: length, power, speed }] }
        samples = [{ t: 0, meters: 0, power, speed }]
        startedAt = at
        crossedAt = at
      }
      if (!samples) return done
      const t = next.seconds - startedAt
      if (t > maxLapSeconds) samples = null
      else if (t >= samples.at(-1)!.t + sampleSeconds)
        samples.push({ t, meters: next.meters % length, power: next.power, speed: next.speed })
      return done
    },
  }
}

/** Straight lines between samples: `from` rises with each sample. */
function between(
  samples: GhostSample[],
  from: 't' | 'meters',
  to: 't' | 'meters',
  value: number,
): number {
  const i = samples.findIndex((sample) => sample[from] >= value)
  if (i <= 0) return (i === 0 ? samples[0]! : samples.at(-1)!)[to]
  const a = samples[i - 1]!
  const b = samples[i]!
  return a[to] + ((b[to] - a[to]) * (value - a[from])) / (b[from] - a[from])
}

/** Meters past the line `elapsed` seconds into the lap, or null once the ghost has finished it. */
export const ghostMeters = (lap: GhostLap, elapsed: number): number | null =>
  elapsed > lap.seconds ? null : between(lap.samples, 't', 'meters', elapsed)

/** Seconds the rider is behind (positive) or ahead of the ghost, `meters` into the lap. */
export const ghostGap = (lap: GhostLap, meters: number, elapsed: number): number =>
  elapsed - between(lap.samples, 'meters', 't', meters)

/** Changes whenever the road a lap was ridden on does. */
export function layoutRevision({
  lengthMeters,
  stepMeters,
  slopes,
  traps,
  travelScale,
}: RouteLayout): string {
  const road = JSON.stringify([
    lengthMeters,
    stepMeters,
    slopes,
    traps,
    ...(travelScale ? [travelScale] : []),
  ])
  let hash = 0x811c9dc5
  for (let i = 0; i < road.length; i++) hash = Math.imul(hash ^ road.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16)
}

/** What is kept for one Route: the best lap and how many Time Trials have reached the line. */
export type GhostRecord = { attempts: number; best: GhostLap | null }

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

function usableLap(lap: GhostLap | null | undefined, lengthMeters: number): lap is GhostLap {
  if (!lap || !finite(lap.seconds) || !Array.isArray(lap.samples) || lap.samples.length < 2)
    return false
  const ordered = lap.samples.every((sample, i) => {
    const before = lap.samples[i - 1]
    return (
      !!sample &&
      [sample.t, sample.meters, sample.power, sample.speed].every(finite) &&
      (before
        ? sample.t > before.t && sample.meters >= before.meters
        : sample.t === 0 && sample.meters === 0)
    )
  })
  const last = lap.samples.at(-1)!
  return ordered && last.t === lap.seconds && Math.abs(last.meters - lengthMeters) < 0.01
}

/** Anything missing, damaged or recorded on another layout reads as no ghost, so a Time Trial still runs. */
export function readGhost(raw: string | null, layout: RouteLayout): GhostRecord {
  const empty = { attempts: 0, best: null }
  try {
    const saved = JSON.parse(raw ?? 'null')
    if (saved?.version !== 1 || saved.revision !== layoutRevision(layout)) return empty
    return {
      attempts: Number.isInteger(saved.attempts) && saved.attempts > 0 ? saved.attempts : 0,
      best: usableLap(saved.best, layout.lengthMeters) ? saved.best : null,
    }
  } catch {
    return empty
  }
}
