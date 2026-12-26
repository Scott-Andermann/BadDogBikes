import { createRideDistance } from './ride-distance'
import type { MomentKind, RideMoment, RideRecording, RideSample, SampleContext } from './ride-fit'
import type { TrainerTelemetry } from './trainer-link'

/**
 * Keeps what a trainer says during a Ride as a recording for the FIT file. `now` is real time: a Race's trainer
 * runs on the Race clock, so its own timestamps are not used. Paused time records nothing.
 */
export function createRideRecorder(now: () => number) {
  const samples: RideSample[] = []
  const distance = createRideDistance()
  const pauses: { startMs: number; endMs: number }[] = []
  let pausedAtMs: number | null = null
  let stopped = false
  let virtualDistance: number | undefined
  let context: SampleContext = {}
  const moments: RideMoment[] = []

  return {
    hear(heard: TrainerTelemetry) {
      if (stopped || pausedAtMs !== null) return
      const atMs = now()
      // One per second is all a FIT file holds.
      const last = samples[samples.length - 1]
      if (!last || Math.floor(atMs / 1000) > Math.floor(last.timestampMs / 1000))
        samples.push({
          ...context,
          ...heard,
          timestampMs: atMs,
          distanceMeters: virtualDistance ?? distance.meters(),
        })
    },
    setDistance(meters: number) {
      if (!stopped && pausedAtMs === null) virtualDistance = meters
    },
    /** Replaces what is filed with each sample from here on. */
    setContext(next: SampleContext) {
      if (!stopped && pausedAtMs === null) context = next
    },
    mark(kind: MomentKind, label?: string) {
      if (!stopped && pausedAtMs === null) moments.push({ kind, atMs: now(), label })
    },
    hearDistance(totalMeters: number) {
      if (!stopped && pausedAtMs === null) distance.hear(totalMeters)
    },
    distanceMeters: distance.meters,
    breakDistanceSegment: distance.breakSegment,
    /** Safe to call again while paused. */
    pause() {
      if (stopped || pausedAtMs !== null) return
      pausedAtMs = now()
      distance.breakSegment()
    },
    resume() {
      if (stopped || pausedAtMs === null) return
      pauses.push({ startMs: pausedAtMs, endMs: now() })
      pausedAtMs = null
    },
    /** The finish line: the seconds the finish stays on screen are not part of the Ride. */
    stop() {
      if (stopped) return
      stopped = true
      const last = samples[samples.length - 1]
      if (last && virtualDistance !== undefined) {
        const at = pausedAtMs ?? now()
        if (Math.floor(at / 1000) > Math.floor(last.timestampMs / 1000))
          samples.push({
            ...last,
            timestampMs: at,
            distanceOnly: true,
            distanceMeters: virtualDistance,
          })
        else last.distanceMeters = virtualDistance
      }
    },
    /** What was recorded so far; a pause still open is dropped, as nothing was recorded in it. Undefined if the trainer never spoke. */
    recording(): RideRecording | undefined {
      const first = samples[0]
      return (
        first && {
          startedAtMs: first.timestampMs,
          samples: [...samples],
          pauses: [...pauses],
          moments: [...moments],
          distanceMeters: virtualDistance ?? distance.meters(),
        }
      )
    },
  }
}
