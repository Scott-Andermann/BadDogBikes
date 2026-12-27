// Watts as they are ridden: a power best called out once the effort is over, and each lap's average.
import { maxCountedWatts, peakSeconds, type PeakSeconds, type Peaks } from '../core/ride-metrics'
import type { createRideRecorder } from '../core/ride-recorder'
import { maxFilledGapSeconds } from '../core/ride-seconds'
import { durations } from './milestones'

export type PeakCallout = { seconds: PeakSeconds; watts: number }

/** A shorter best comes too often to look up for. */
const watched = peakSeconds.filter((seconds) => seconds >= 60)
const longest = Math.max(...watched)
/** An effort is over once the rolling average falls below this share of its best. */
const overShare = 0.97
/** Ridden seconds before the same duration is called out again. */
const quietSeconds = 5 * 60

/** `bests` is read as it goes, so it may be filled in after the Ride starts. A duration without a best is never called out. */
export function createPeakWatch(bests: Peaks) {
  const latest = new Array<number>(longest).fill(0)
  const efforts = watched.map((seconds) => ({
    seconds,
    sum: 0,
    /** The most the window has held in an effort that is beating the best. */
    top: null as number | null,
    /** The best watts of this Ride's own efforts, which the next one has to beat too. */
    beaten: 0,
    calledAt: -Infinity,
  }))
  /** Seconds since the last break, and in all. */
  let length = 0
  let heard = 0
  /** The longest best that is over, until no longer effort is still beating its own: one effort gives one callout. */
  let held: (typeof efforts)[number] | null = null

  function end(effort: (typeof efforts)[number]) {
    effort.beaten = Math.round(effort.top! / effort.seconds)
    effort.top = null
    if (heard - effort.calledAt >= quietSeconds && effort.seconds >= (held?.seconds ?? 0))
      held = effort
  }

  function stop() {
    for (const effort of efforts) {
      if (effort.top !== null) end(effort)
      effort.sum = 0
    }
    length = 0
  }

  function release(): PeakCallout | null {
    const effort = held
    if (!effort || efforts.some((other) => other.seconds > effort.seconds && other.top !== null))
      return null
    held = null
    effort.calledAt = heard
    return { seconds: effort.seconds, watts: effort.beaten }
  }

  return {
    /** Once per ridden second. Returns a callout once the whole effort is over. */
    hear(watts: number | null): PeakCallout | null {
      heard++
      if (watts === null) stop()
      else {
        for (const effort of efforts) {
          const { seconds } = effort
          effort.sum += watts
          if (length >= seconds) effort.sum -= latest[(length - seconds) % longest]!
          const best = bests[seconds]
          if (length + 1 < seconds || best === undefined) continue
          // Rounded as the saved peak is, so the two always agree.
          if (effort.top === null) {
            if (Math.round(effort.sum / seconds) > Math.max(best, effort.beaten))
              effort.top = effort.sum
          } else if (effort.sum > effort.top) effort.top = effort.sum
          else if (effort.sum < overShare * effort.top) end(effort)
        }
        latest[length % longest] = watts
        length++
      }
      return release()
    },
    /** A pause or lost connection. It ends every effort; a best among them comes with the next second ridden. */
    break: stop,
    /** The end of the Ride: there is no next second, so a best that was waiting comes now. */
    finish(): PeakCallout | null {
      stop()
      return release()
    },
  }
}

/** Turns samples into the same row a second that `rideSeconds` makes of the recording, as they come in. */
export function createLiveWatts(bests: Peaks) {
  const watch = createPeakWatch(bests)
  let second = -Infinity
  let last: number | null = null
  /** Whether the next row follows on from the last one. */
  let joined = false
  let paused = false
  let lapSum = 0
  let lapCount = 0

  function row(watts: number | null) {
    if (watts !== null) {
      lapSum += watts
      lapCount++
    }
    return watch.hear(watts)
  }
  function breakOff() {
    joined = false
    watch.break()
  }

  return {
    hear(powerWatts: number, atMs: number): PeakCallout | null {
      const at = Math.floor(atMs / 1000)
      if (paused || at <= second) return null
      const missed = at - second - 1
      if (missed >= maxFilledGapSeconds) breakOff()
      let callout: PeakCallout | null = null
      if (joined) for (let i = 0; i < missed; i++) callout = row(last) ?? callout
      last = powerWatts > maxCountedWatts ? null : powerWatts
      second = at
      joined = true
      return row(last) ?? callout
    },
    /** Safe to call again while paused. */
    pause() {
      if (paused) return
      paused = true
      breakOff()
    },
    resume() {
      paused = false
    },
    /** A best still waiting as the Ride ends. */
    finish(): PeakCallout | null {
      breakOff()
      return watch.finish()
    },
    /** The average since the last lap ended, or null if fewer than half of its `seconds` have a reading. */
    endLap(seconds: number): number | null {
      const average = lapCount > 0 && lapCount >= seconds / 2 ? Math.round(lapSum / lapCount) : null
      lapSum = 0
      lapCount = 0
      return average
    },
  }
}

export type LiveWatts = ReturnType<typeof createLiveWatts>
type Recorder = ReturnType<typeof createRideRecorder>

/** The recorder, with `live` hearing just what it records. `now` is the recorder's own clock. */
export function recordLive(
  recorder: Recorder,
  live: LiveWatts,
  now: () => number,
  onBest: (best: PeakCallout) => void,
): Recorder {
  let stopped = false
  return {
    ...recorder,
    hear(heard) {
      recorder.hear(heard)
      const best = live.hear(heard.powerWatts, now())
      if (best) onBest(best)
    },
    pause() {
      recorder.pause()
      live.pause()
    },
    resume() {
      recorder.resume()
      if (!stopped) live.resume()
    },
    stop() {
      recorder.stop()
      stopped = true
      live.pause()
      const best = live.finish()
      if (best) onBest(best)
    },
  }
}

export const calloutText = ({ seconds, watts }: PeakCallout) =>
  `★ Best ${durations[seconds]} in 90 days · ${watts} W`
