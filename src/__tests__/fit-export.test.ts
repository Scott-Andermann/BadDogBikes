import FitParser from 'fit-file-parser'
import { encodeFitActivity } from '../core/fit-export'

const startMs = Date.UTC(2026, 0, 2, 3, 4, 5)
const samples = [
  { timestampMs: startMs + 100, powerWatts: 242.6, cadenceRpm: 87.4, heartRateBpm: 143 },
  { timestampMs: startMs + 1950, powerWatts: 0, cadenceRpm: 0 },
] as const
const decoder = new FitParser({ force: false, strict: true, mode: 'list' })

test.each([
  ['finished', 62_125, '2026-01-02T03:05:07.000Z'],
  ['forfeited', 2_250, '2026-01-02T03:04:07.000Z'],
])('exports the recorded samples and cycling summary of a %s ride', async (_, durationMs, end) => {
  const bytes = encodeFitActivity({ startMs, endMs: startMs + durationMs, samples })
  const fit = await decoder.parseAsync(Uint8Array.from(bytes).buffer)

  expect(fit.records).toEqual([
    {
      timestamp: new Date('2026-01-02T03:04:05.000Z'),
      power: 243,
      cadence: 87,
      heart_rate: 143,
    },
    { timestamp: new Date('2026-01-02T03:04:06.000Z'), power: 0, cadence: 0 },
  ])
  expect(fit.activity).toMatchObject({
    num_sessions: 1,
    timestamp: new Date(end),
    total_timer_time: durationMs / 1000,
  })
  expect(fit.sessions).toEqual([
    expect.objectContaining({
      sport: 'cycling',
      sub_sport: 'indoor_cycling',
      start_time: new Date(startMs),
      timestamp: new Date(end),
      total_elapsed_time: durationMs / 1000,
      total_timer_time: durationMs / 1000,
      num_laps: 1,
    }),
  ])
  expect(fit.laps).toEqual([
    expect.objectContaining({ start_time: new Date(startMs), timestamp: new Date(end) }),
  ])
})

test.each([
  ['no samples', []],
  ['unordered timestamps', [samples[1], samples[0]]],
  ['sample after the ride', [{ ...samples[0], timestampMs: startMs + 3000 }]],
  ['non-finite power', [{ ...samples[0], powerWatts: NaN }]],
  ['reserved cadence value', [{ ...samples[0], cadenceRpm: 255 }]],
])('rejects %s rather than emitting an invalid activity', (_, invalidSamples) => {
  expect(() =>
    encodeFitActivity({ startMs, endMs: startMs + 2000, samples: invalidSamples }),
  ).toThrow(RangeError)
})
