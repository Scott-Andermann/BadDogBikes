import { powerPeaks } from '../core/ride-metrics'
import { createRideRecorder } from '../core/ride-recorder'
import { rideSeconds } from '../core/ride-seconds'
import { createLiveWatts, createPeakWatch, recordLive, type PeakCallout } from './peakWatch'

type Watch = ReturnType<typeof createPeakWatch>
/** Rides `seconds` at `watts` and gives the callouts, with the second of this stretch each came in. */
const ride = (watch: Watch, watts: number | null, seconds: number) =>
  Array.from({ length: seconds }, (_, i) => ({ at: i + 1, callout: watch.hear(watts) })).filter((x) => x.callout)

it('calls a best out once, after the effort', () => {
  const watch = createPeakWatch({ 60: 300 })
  expect(ride(watch, 320, 70)).toEqual([])
  // 3% off a 320 W minute takes three seconds at 100 W. The rest is still over 300 W for a moment, but is no new best.
  expect(ride(watch, 100, 100)).toEqual([{ at: 3, callout: { seconds: 60, watts: 320 } }])
})

it('never joins two efforts across a break', () => {
  const watch = createPeakWatch({ 60: 300 })
  ride(watch, 320, 40)
  watch.break()
  expect(ride(watch, 320, 40)).toEqual([])
  expect(ride(watch, 100, 60)).toEqual([])
})

it('leaves out a duration with no best to beat, and a best that is only matched', () => {
  const watch = createPeakWatch({ 300: 330 })
  expect([...ride(watch, 330, 400), ...ride(watch, 100, 300)]).toEqual([])
})

it('names only the longest of the efforts a break ends, once riding goes on', () => {
  const watch = createPeakWatch({ 60: 300, 300: 280 })
  ride(watch, 320, 310)
  watch.break()
  expect(ride(watch, 100, 100)).toEqual([{ at: 1, callout: { seconds: 300, watts: 320 } }])
})

it('shows a duration again only after five minutes, and only for more watts', () => {
  const watch = createPeakWatch({ 60: 300 })
  const sprint = (watts: number, rest: number) => [...ride(watch, watts, 60), ...ride(watch, 100, rest)].map((x) => x.callout!.watts)
  expect(sprint(320, 100)).toEqual([320])
  expect(sprint(340, 300)).toEqual([]) // too soon, but it is the one to beat now
  expect(sprint(330, 100)).toEqual([])
  expect(sprint(350, 100)).toEqual([350])
})

it.each(['late samples', 'short dropout', 'long dropout', 'spike', 'pause'])('agrees to the watt with the peak that is saved: %s', (trouble) => {
  let nowMs = 1_000_400
  const called: PeakCallout[] = []
  const recorder = recordLive(createRideRecorder(() => nowMs), createLiveWatts({ 60: 200 }), () => nowMs, (best) => called.push(best))
  let random = 7
  const next = () => (random = (random * 16807) % 2147483647) / 2147483647
  const hear = (powerWatts: number) => recorder.hear({ timestampMs: 0, powerWatts, cadenceRpm: 90 })
  /** Some four samples a second, none on the second. */
  const pedal = (watts: number, seconds: number) => {
    for (const end = nowMs + seconds * 1000; nowMs < end; nowMs += 180 + Math.round(next() * 140)) hear(Math.round(watts + 40 * next()))
  }
  pedal(400, 40)
  if (trouble === 'short dropout') nowMs += 2_500
  if (trouble === 'long dropout') nowMs += 6_000
  if (trouble === 'spike') { nowMs += 1_000; hear(9_000); nowMs += 1_000 }
  if (trouble === 'pause') {
    recorder.pause()
    pedal(900, 2) // not ridden
    recorder.resume()
  }
  pedal(320, 70)
  pedal(50, 90)
  recorder.stop()

  const saved = powerPeaks(rideSeconds(recorder.recording()!))[60]
  expect(called).toEqual([{ seconds: 60, watts: saved }])
})

it('averages a lap over its own seconds, unless fewer than half have a reading', () => {
  const live = createLiveWatts({})
  let atMs = 0
  const pedal = (watts: number, seconds: number) => { for (let i = 0; i < seconds; i++, atMs += 1000) live.hear(watts, atMs) }
  pedal(500, 20)
  live.endLap(20)
  pedal(200, 30)
  pedal(300, 30)
  expect(live.endLap(60)).toBe(250)
  pedal(200, 29)
  expect(live.endLap(60)).toBeNull()
})
