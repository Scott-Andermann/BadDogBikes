import type { RideRecording, RideSample } from '../core/ride-fit'
import { buildChart, decodeChart, encodeChart } from './rideChart'

const sample = (atMs: number, more: Partial<RideSample> = {}): RideSample => ({
  timestampMs: atMs,
  powerWatts: 200,
  cadenceRpm: 90,
  ...more,
})

/** Three seconds, a pause, two more, then 10 s of silence. */
const recording: RideRecording = {
  startedAtMs: 1000,
  samples: [
    sample(1000, { rideSeconds: 0.10000004, courseMeters: 1.04, speedKmh: 30.04 }),
    sample(2000, { powerWatts: 32_767, cadenceRpm: 4000 }),
    // 3 s on: rows are filled in.
    sample(5000, { heartRateBpm: 150, targetWatts: 210.4 }),
    sample(65_000, { elevationMeters: -2.06, gapSeconds: -1.234, place: 2 }),
    sample(66_000),
    sample(76_000),
  ],
  pauses: [{ startMs: 6000, endMs: 64_000 }],
  moments: [
    { kind: 'challenge', atMs: 500 },
    { kind: 'trap', atMs: 3400 }, // in a filled second
    { kind: 'spill', atMs: 64_500 }, // after the pause, before its first sample
    { kind: 'card', atMs: 66_900, label: 'x'.repeat(150) },
    { kind: 'recovery', atMs: 70_000 }, // in the dropout
    { kind: 'shortcut', atMs: 90_000 }, // after the last row
  ],
}
const ghost = { seconds: 61.5, samples: [{ t: 0, meters: 0, power: 250.4, speed: 10 }] }
const chart = buildChart(7, recording, ghost)
const file = () => JSON.parse(new TextDecoder().decode(encodeChart(chart)))
const bytesOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

it('places each moment on the row clock, across a filled gap, a pause and a dropout', () => {
  expect(chart.rows).toHaveLength(8)
  expect(chart.moments.map((m) => m.t)).toEqual([0, 2, 5, 6, 7, 8])
  expect(chart.moments[3]?.label).toHaveLength(100)
})

it('rounds readings, and drops one the file could not be read back with', () => {
  expect(chart.rows[0]).toMatchObject({ rideSeconds: 0.1, courseMeters: 1, speedKmh: 30 })
  expect(chart.rows[1]).toMatchObject({ watts: null, cadenceRpm: null })
  expect(chart.rows[5]).toMatchObject({ elevationMeters: -2.1, gapSeconds: -1.23, broken: true })
  expect(chart.ghostBefore).toEqual({
    seconds: 61.5,
    points: [{ t: 0, meters: 0, watts: 250, speedKmh: 36 }],
  })
})

it('reads back what it wrote', () => {
  expect(decodeChart(7, encodeChart(chart))).toEqual(chart)
  const bare = buildChart(7, { startedAtMs: 0, samples: [sample(0)], pauses: [] })
  expect(decodeChart(7, encodeChart(bare))).toEqual(bare)
})

it('refuses another Ride, and a cut-off, damaged or huge file', () => {
  const bytes = encodeChart(chart)
  expect(decodeChart(8, bytes)).toBeNull()
  expect(decodeChart(7, bytes.slice(0, -20))).toBeNull()
  const huge = new Uint8Array(8 * 1024 * 1024 + 1).fill(32)
  huge.set(bytes)
  expect(decodeChart(7, huge)).toBeNull()
  expect(decodeChart(7, huge.slice(0, -1))).toEqual(chart)

  const short = file()
  short.columns.watts.pop()
  expect(decodeChart(7, bytesOf(short))).toBeNull()
  const jumping = file()
  jumping.columns.t[3] = 9
  expect(decodeChart(7, bytesOf(jumping))).toBeNull()
  const unbelievable = file()
  unbelievable.columns.watts[0] = 1e9
  expect(decodeChart(7, bytesOf(unbelievable))).toBeNull()
})
