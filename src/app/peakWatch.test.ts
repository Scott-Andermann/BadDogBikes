import { powerPeaks } from '../core/ride-metrics'
import { createRideRecorder } from '../core/ride-recorder'
import { rideSeconds } from '../core/ride-seconds'
import { createLiveWatts, createPeakWatch, recordLive, type PeakCallout } from './peakWatch'

type Watch = ReturnType<typeof createPeakWatch>
/** Rides `seconds` at `watts` and gives the callouts, with the second of this stretch each came in. */
const ride = (watch: Watch, watts: number | null, seconds: number) =>
  Array.from({ length: seconds }, (_, i) => ({ at: i + 1, callout: watch.hear(watts) })).filter(
    (x) => x.callout,
  )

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

it('gives one callout for one long effort, the longest', () => {
  const watch = createPeakWatch({ 60: 300, 300: 280 })
  expect(ride(watch, 320, 310)).toEqual([])
  // The minute is over after 3 s, the five minutes after 14.
  expect(ride(watch, 100, 400)).toEqual([{ at: 14, callout: { seconds: 300, watts: 320 } }])
})

it('falls back on the shorter best if the longer one was called out too recently', () => {
  const watch = createPeakWatch({ 60: 400, 300: 280 })
  ride(watch, 320, 300)
  expect(ride(watch, 100, 20)).toEqual([{ at: 14, callout: { seconds: 300, watts: 320 } }])
  // A hard minute straight after lifts the last five over 320 W too, but those can't be shown again yet.
  const again = [...ride(watch, 420, 60), ...ride(watch, 330, 20), ...ride(watch, 100, 400)]
  expect(again.map((x) => x.callout)).toEqual([{ seconds: 60, watts: 420 }])
})

it('counts the five minutes from when a held best was shown', () => {
  const watch = createPeakWatch({ 60: 300, 300: 280 })
  // The hard minute ends inside the five, so it is held, and a break brings only the longer one.
  expect([...ride(watch, 330, 300), ...ride(watch, 400, 60), ...ride(watch, 330, 100)]).toEqual([])
  watch.break()
  expect(ride(watch, 420, 1)).toEqual([{ at: 1, callout: { seconds: 300, watts: 344 } }])
  // The minute was never shown, so it is free to be.
  expect([...ride(watch, 420, 60), ...ride(watch, 100, 60)].map((x) => x.callout)).toEqual([
    { seconds: 60, watts: 420 },
  ])
})

it('shows a duration again only after five minutes, and only for more watts', () => {
  const watch = createPeakWatch({ 60: 300 })
  const sprint = (watts: number, rest: number) =>
    [...ride(watch, watts, 60), ...ride(watch, 100, rest)].map((x) => x.callout!.watts)
  expect(sprint(320, 100)).toEqual([320])
  expect(sprint(340, 300)).toEqual([]) // too soon, but it is the one to beat now
  expect(sprint(330, 100)).toEqual([])
  expect(sprint(350, 100)).toEqual([350])
})

it.each(['late samples', 'short dropout', 'long dropout', 'spike', 'pause'])(
  'agrees to the watt with the peak that is saved: %s',
  (trouble) => {
    let nowMs = 1_000_400
    const called: PeakCallout[] = []
    const recorder = recordLive(
      createRideRecorder(() => nowMs),
      createLiveWatts({ 60: 200 }),
      () => nowMs,
      (best) => called.push(best),
    )
    let random = 7
    const next = () => (random = (random * 16807) % 2147483647) / 2147483647
    const hear = (powerWatts: number) =>
      recorder.hear({ timestampMs: 0, powerWatts, cadenceRpm: 90 })
    /** Some four samples a second, none on the second. */
    const pedal = (watts: number, seconds: number) => {
      for (const end = nowMs + seconds * 1000; nowMs < end; nowMs += 180 + Math.round(next() * 140))
        hear(Math.round(watts + 40 * next()))
    }
    pedal(400, 40)
    if (trouble === 'short dropout') nowMs += 2_500
    if (trouble === 'long dropout') nowMs += 6_000
    if (trouble === 'spike') {
      nowMs += 1_000
      hear(9_000)
      nowMs += 1_000
    }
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
  },
)

it.each(['riding', 'paused'])(
  'calls out a best still waiting on a longer effort when the Ride ends, once, from %s',
  (state) => {
    let nowMs = 1_000_000
    const called: PeakCallout[] = []
    const recorder = recordLive(
      createRideRecorder(() => nowMs),
      createLiveWatts({ 60: 300, 300: 280 }),
      () => nowMs,
      (best) => called.push(best),
    )
    const pedal = (watts: number, seconds: number) => {
      for (let i = 0; i < seconds; i++, nowMs += 1000)
        recorder.hear({ timestampMs: nowMs, powerWatts: watts, cadenceRpm: 90 })
    }
    // The minute is over, while the five minutes go on beating their best.
    pedal(320, 310)
    pedal(150, 6)
    expect(called).toEqual([])
    if (state === 'paused') recorder.pause()
    recorder.stop()
    recorder.stop()
    expect(called).toEqual([{ seconds: 300, watts: 320 }])
  },
)

it('averages a lap over its own seconds, unless fewer than half have a reading', () => {
  const live = createLiveWatts({})
  let atMs = 0
  const pedal = (watts: number, seconds: number) => {
    for (let i = 0; i < seconds; i++, atMs += 1000) live.hear(watts, atMs)
  }
  pedal(500, 20)
  live.endLap(20)
  pedal(200, 30)
  pedal(300, 30)
  expect(live.endLap(60)).toBe(250)
  pedal(200, 29)
  expect(live.endLap(60)).toBeNull()
})
