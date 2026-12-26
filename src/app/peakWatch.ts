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
  let waiting: PeakCallout | null = null

  /** Ends these efforts, listed shortest first, and picks the one to call out. */
  function end(over: typeof efforts): PeakCallout | null {
    let called: (typeof efforts)[number] | undefined
    for (const effort of over) {
      effort.beaten = Math.round(effort.top! / effort.seconds)
      effort.top = null
      if (heard - effort.calledAt >= quietSeconds) called = effort
    }
    if (!called) return null
    called.calledAt = heard
    return { seconds: called.seconds, watts: called.beaten }
  }

  function stop() {
    waiting = end(efforts.filter((effort) => effort.top !== null)) ?? waiting
    length = 0
    for (const effort of efforts) effort.sum = 0
  }

  return {
    /** Once per ridden second. Returns a callout once the effort is over. */
    hear(watts: number | null): PeakCallout | null {
      heard++
      const over: typeof efforts = []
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
            if (Math.round(effort.sum / seconds) > Math.max(best, effort.beaten)) effort.top = effort.sum
          } else if (effort.sum > effort.top) effort.top = effort.sum
          else if (effort.sum < overShare * effort.top) over.push(effort)
        }
        latest[length % longest] = watts
        length++
      }
      const callout = end(over) ?? waiting
      waiting = null
      return callout
    },
    /** A pause or lost connection. It ends every effort; a best among them comes with the next second ridden. */
    break: stop,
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
export function recordLive(recorder: Recorder, live: LiveWatts, now: () => number, onBest: (best: PeakCallout) => void): Recorder {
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
    },
  }
}

export const calloutText = ({ seconds, watts }: PeakCallout) => `★ Best ${durations[seconds]} in 90 days · ${watts} W`
