import { createRideRecorder } from './ride-recorder'

test('records simulated progress across pauses without crediting trainer distance', () => {
  let now = 1000
  const recorder = createRideRecorder(() => now)
  recorder.setDistance(100)
  recorder.hear({ timestampMs: now, powerWatts: 150, cadenceRpm: 80 })
  recorder.pause()
  recorder.setDistance(500)
  now = 3000
  recorder.resume()
  recorder.setDistance(120)
  recorder.hear({ timestampMs: now, powerWatts: 160, cadenceRpm: 85 })
  expect(recorder.recording()).toMatchObject({
    distanceMeters: 120,
    samples: [{ distanceMeters: 100 }, { distanceMeters: 120 }],
    pauses: [{ startMs: 1000, endMs: 3000 }],
  })
})

test('the last FIT sample includes progress after the final telemetry update', () => {
  let now = 1000
  const recorder = createRideRecorder(() => now)
  recorder.setDistance(10)
  recorder.hear({ timestampMs: now, powerWatts: 150, cadenceRpm: 80 })
  now = 2000
  recorder.setDistance(25)
  recorder.stop()
  expect(recorder.recording()).toMatchObject({
    distanceMeters: 25,
    samples: [
      { timestampMs: 1000, distanceMeters: 10 },
      { timestampMs: 2000, distanceMeters: 25 },
    ],
  })
})
