import { judgeCompliance, type ComplianceInput } from './compliance'

const floorWatts = 200
type Reading = { watts?: number; rpm?: number }
const at = (readings: readonly Reading[]) =>
  readings.map(({ watts = 200, rpm = 90 }, index) => ({
    timestampMs: index * 1000,
    powerWatts: watts,
    cadenceRpm: rpm,
  }))
/** Judges a Challenge that ends one second after its last sample. */
const judge = (samples: ComplianceInput['samples'], excluded: ComplianceInput['excluded'] = []) =>
  judgeCompliance({
    samples,
    floorWatts,
    excluded,
    startMs: 0,
    endMs: (samples.at(-1)?.timestampMs ?? 0) + 1000,
  })
const twenty = (off: number, reading: Reading) =>
  at(Array.from({ length: 20 }, (_, index) => (index < off ? reading : {})))

test.each([
  [4, 'pass', 0.8],
  [5, 'loss', 0.75],
])('with %i of 20 samples too easy, the Challenge is a %s', (off, outcome, compliance) => {
  const samples = twenty(off, { watts: 100 })
  expect(judge(samples)).toEqual({ outcome, compliance })
})

test.each([
  [179.9, 'loss'],
  [180, 'pass'],
  [400, 'pass'],
])('riding %d W against a 200 W Plan is a %s: the Plan is a floor', (watts, outcome) => {
  const samples = at([{ watts }])
  expect(judge(samples).outcome).toBe(outcome)
})

test.each([
  [1, 59, 'pass'],
  [5, 59, 'loss'],
  [5, 60, 'pass'],
])('%i of 20 samples at %i rpm is a %s', (off, rpm, outcome) => {
  const samples = twenty(off, { rpm })
  expect(judge(samples).outcome).toBe(outcome)
})

test('an excluded window counts neither way, up to but not including its end', () => {
  const samples = at([{}, { watts: 0 }, { watts: 0 }, {}])
  const until = (endMs: number) => judge(samples, [{ startMs: 1000, endMs }])
  expect(until(3000)).toEqual({ outcome: 'pass', compliance: 1 })
  expect(until(2000)).toEqual({ outcome: 'loss', compliance: 2 / 3 })
})

test.each([
  ['no telemetry', []],
  ['only excluded telemetry', at([{}])],
])('leaves a Challenge unscored with %s', (_, samples) => {
  expect(judge(samples, [{ startMs: 0, endMs: 2000 }])).toEqual({
    outcome: 'unscored',
    compliance: null,
  })
})

describe('when the trainer falls silent', () => {
  const hundred = { floorWatts, excluded: [], startMs: 0, endMs: 100_000 }
  const seconds = (count: number, watts = 200) =>
    at(Array.from({ length: count }, () => ({ watts })))

  test.each([
    [78, 'pass'], // silent from 80 s: exactly a fifth is missing
    [77, 'unscored'],
  ])('%i s of data in a 100 s Challenge is a %s', (count, outcome) => {
    expect(judgeCompliance({ ...hundred, samples: seconds(count) }).outcome).toBe(outcome)
  })

  test('a few weak seconds are not a loss either', () => {
    expect(judgeCompliance({ ...hundred, samples: seconds(5, 50) }).outcome).toBe('unscored')
  })

  test('silence during an excluded window does not count, even where windows overlap', () => {
    const excluded = [
      { startMs: 50_000, endMs: 90_000 },
      { startMs: 60_000, endMs: 100_000 },
    ]
    const samples = seconds(48)
    expect(judgeCompliance({ ...hundred, samples, excluded }).outcome).toBe('pass')
  })
})
