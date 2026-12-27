import type { RideRecording, RideSample } from './ride-fit'
import { averageOf, powerPeaks, rideNumbers } from './ride-metrics'
import { rideSeconds } from './ride-seconds'

const sample = (atMs: number, powerWatts: number, more: Partial<RideSample> = {}): RideSample => ({
  timestampMs: atMs,
  powerWatts,
  cadenceRpm: 90,
  ...more,
})
/** One sample a second from `fromSecond`. */
const run = (watts: number, seconds: number, fromSecond = 0) =>
  Array.from({ length: seconds }, (_, i) => sample((fromSecond + i) * 1000, watts))
const rowsOf = (samples: RideSample[], pauses: RideRecording['pauses'] = []) =>
  rideSeconds({ startedAtMs: 0, samples, pauses })
const steady = (watts: number, seconds: number) => rowsOf(run(watts, seconds))

describe('rideSeconds', () => {
  it('fills a gap of up to 3 whole seconds despite jitter, and breaks on a longer one', () => {
    const rows = rowsOf([
      sample(900, 100, { heartRateBpm: 120, targetWatts: 150 }),
      sample(1700, 110), // 0.8 s later, the next second
      sample(4100, 120, { heartRateBpm: 130 }), // 3 whole seconds on
      sample(8000, 130), // 4 whole seconds on
    ])

    expect(rows.map((r) => [r.t, r.watts, r.heartRateBpm, r.broken])).toEqual([
      [0, 100, 120, undefined],
      [1, 110, null, undefined],
      [2, 110, null, undefined],
      [3, 110, null, undefined],
      [4, 120, 130, undefined],
      [5, 130, null, true],
    ])
    expect(rows[0]?.targetWatts).toBe(150)
  })

  it('adds no time for a pause, however short, and marks the row after it', () => {
    const rows = rowsOf(
      [sample(1000, 100), sample(3000, 110), sample(4000, 120)],
      [{ startMs: 1200, endMs: 1900 }],
    )

    expect(rows.map((r) => [r.watts, r.broken])).toEqual([
      [100, undefined],
      [110, true],
      [120, undefined],
    ])
  })

  it('has no readings in the closing distance-only row', () => {
    const rows = rowsOf([
      sample(0, 200, { heartRateBpm: 140 }),
      sample(1000, 200, { heartRateBpm: 140, distanceOnly: true }),
    ])

    expect(rows[1]).toMatchObject({ watts: null, cadenceRpm: null, heartRateBpm: null })
  })
})

describe('ride numbers', () => {
  it('gives a Load of 100 for one hour at FTP', () => {
    expect(rideNumbers(steady(250, 3600), 250)).toMatchObject({
      ridingSeconds: 3600,
      averageWatts: 250,
      weightedWatts: 250,
      intensity: 1,
      load: 100,
      workKj: 900,
    })
  })

  it('weights hard stretches above the plain average', () => {
    const rows = rowsOf([0, 1, 2, 3].flatMap((i) => run(i % 2 ? 300 : 200, 600, i * 600)))

    const numbers = rideNumbers(rows, 250)

    expect(numbers?.averageWatts).toBe(250)
    expect(numbers?.weightedWatts).toBeGreaterThanOrEqual(262)
    expect(numbers?.weightedWatts).toBeLessThanOrEqual(266)
  })

  it('gives no weighted power, Intensity or Load under 10 minutes', () => {
    expect(rideNumbers(steady(250, 599), 250)).toMatchObject({
      weightedWatts: null,
      intensity: null,
      load: null,
    })
  })

  it('counts each zone from its lower limit', () => {
    const watts = [137, 138, 187, 188, 224, 225, 262, 263, 299, 300]
    const rows = rowsOf(watts.map((w, i) => sample(i * 1000, w)))

    expect(rideNumbers(rows, 250)?.zoneSeconds).toEqual([1, 2, 2, 2, 2, 1])
  })

  it('has no numbers when no row has watts', () => {
    expect(rideNumbers(steady(3000, 10), 250)).toBeNull()
  })

  it.each([
    ['lost connection', rowsOf([...run(300, 299), ...run(300, 299, 319)])],
    [
      'pause',
      rowsOf([...run(300, 299), ...run(300, 299, 319)], [{ startMs: 299e3, endMs: 318e3 }]),
    ],
    // The samples are too close to break on silence, so only the pause can.
    [
      'short pause',
      rowsOf([...run(300, 299), ...run(300, 299, 300)], [{ startMs: 298500, endMs: 299500 }]),
    ],
  ])('never makes a power best across a %s', (_, rows) => {
    const peaks = powerPeaks(rows)

    expect(peaks[300]).toBeUndefined()
    expect(peaks[60]).toBe(300)
  })

  it('leaves a power spike out of bests', () => {
    const rows = rowsOf([...run(200, 30), sample(30_000, 3000), ...run(200, 30, 31)])

    expect(powerPeaks(rows)[5]).toBe(200)
    expect(rideNumbers(rows, 250)?.averageWatts).toBe(200)
  })

  it('averages only the rows with a reading, from `from` up to `to`', () => {
    const rows = rowsOf(
      Array.from({ length: 60 }, (_, i) =>
        sample(i * 1000, 200, i < 10 ? { heartRateBpm: 140 + 2 * i } : {}),
      ),
    )

    expect(averageOf(rows, 'heartRateBpm')).toBe(149)
    expect(averageOf(rows, 'heartRateBpm', 2, 5)).toBe(146)
    expect(averageOf(rows, 'heartRateBpm', 10)).toBeNull()
    expect(rows.filter((r) => r.heartRateBpm === null)).toHaveLength(50)
  })
})
