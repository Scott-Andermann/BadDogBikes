import { judgeCompliance } from './compliance'

const floorWatts = 200
type Reading = { watts?: number; rpm?: number }
const at = (readings: readonly Reading[]) =>
  readings.map(({ watts = 200, rpm = 90 }, index) => ({
    timestampMs: index * 1000,
    powerWatts: watts,
    cadenceRpm: rpm,
  }))
const twenty = (off: number, reading: Reading) =>
  at(Array.from({ length: 20 }, (_, index) => (index < off ? reading : {})))

test.each([
  [4, 'pass', 0.8],
  [5, 'loss', 0.75],
])('with %i of 20 samples too easy, the Challenge is a %s', (off, outcome, compliance) => {
  const samples = twenty(off, { watts: 100 })
  expect(judgeCompliance({ samples, floorWatts, excluded: [] })).toEqual({ outcome, compliance })
})

test.each([
  [179.9, 'loss'],
  [180, 'pass'],
  [400, 'pass'],
])('riding %d W against a 200 W Plan is a %s: the Plan is a floor', (watts, outcome) => {
  const samples = at([{ watts }])
  expect(judgeCompliance({ samples, floorWatts, excluded: [] }).outcome).toBe(outcome)
})

test.each([
  [1, 59, 'pass'],
  [5, 59, 'loss'],
  [5, 60, 'pass'],
])('%i of 20 samples at %i rpm is a %s', (off, rpm, outcome) => {
  const samples = twenty(off, { rpm })
  expect(judgeCompliance({ samples, floorWatts, excluded: [] }).outcome).toBe(outcome)
})

test('an excluded window counts neither way, up to but not including its end', () => {
  const samples = at([{}, { watts: 0 }, { watts: 0 }, {}])
  const judge = (endMs: number) =>
    judgeCompliance({ samples, floorWatts, excluded: [{ startMs: 1000, endMs }] })
  expect(judge(3000)).toEqual({ outcome: 'pass', compliance: 1 })
  expect(judge(2000)).toEqual({ outcome: 'loss', compliance: 2 / 3 })
})

test.each([
  ['no telemetry', []],
  ['only excluded telemetry', at([{}])],
])('leaves a Challenge unscored with %s', (_, samples) => {
  expect(judgeCompliance({ samples, floorWatts, excluded: [{ startMs: 0, endMs: 2000 }] })).toEqual(
    { outcome: 'unscored', compliance: null },
  )
})
