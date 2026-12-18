import { judgeCompliance } from './compliance'

test.each([
  [17, 'pass'],
  [16, 'loss'],
])('judges %i of 20 samples in the inclusive power band', (inBand, outcome) => {
  const samples = Array.from({ length: 20 }, (_, index) => ({
    timestampMs: 2000 + index * 1000,
    powerWatts: index < inBand ? (index % 2 === 0 ? 190 : 210) : 211,
    cadenceRpm: 60,
    targetWatts: 200,
  }))

  expect(judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [] })).toEqual({
    outcome,
    compliance: inBand / 20,
  })
})

test('loses on one eligible cadence collapse even when power stays on target', () => {
  const samples = [
    { timestampMs: 2000, powerWatts: 200, cadenceRpm: 80, targetWatts: 200 },
    { timestampMs: 3000, powerWatts: 200, cadenceRpm: 59, targetWatts: 200 },
  ]

  expect(judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [] })).toEqual({
    outcome: 'loss',
    compliance: 1,
  })
})

test.each([
  [0, 200],
  [10000, 250],
  [20000, 200],
])('excludes settling telemetry after the transition at %i ms', (transitionMs, targetWatts) => {
  const samples = [
    { timestampMs: transitionMs, powerWatts: 0, cadenceRpm: 0, targetWatts },
    { timestampMs: transitionMs + 1999, powerWatts: 0, cadenceRpm: 0, targetWatts },
    { timestampMs: transitionMs + 2000, powerWatts: targetWatts, cadenceRpm: 80, targetWatts },
  ]

  expect(
    judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [10000, 20000] }),
  ).toEqual({ outcome: 'pass', compliance: 1 })
})

test.each([
  { scenario: 'no telemetry', samples: [] },
  {
    scenario: 'only settling telemetry',
    samples: [{ timestampMs: 500, powerWatts: 200, cadenceRpm: 80, targetWatts: 200 }],
  },
])('leaves a Challenge unscored with $scenario', ({ samples }) => {
  expect(judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [] })).toEqual({
    outcome: 'unscored',
    compliance: null,
  })
})

test.each([
  [239.39999999999998, 'loss', 0],
  [239.4, 'pass', 1],
  [264.6, 'pass', 1],
  [264.6000000000001, 'loss', 0],
])('judges %d W against a 252 W target', (powerWatts, outcome, compliance) => {
  const samples = [{ timestampMs: 2000, powerWatts, cadenceRpm: 80, targetWatts: 252 }]

  expect(judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [] })).toEqual({
    outcome,
    compliance,
  })
})

test('judges each ridden sample against the target active at that time', () => {
  const samples = [
    { timestampMs: 2000, powerWatts: 200, cadenceRpm: 80, targetWatts: 200 },
    { timestampMs: 12000, powerWatts: 250, cadenceRpm: 80, targetWatts: 250 },
    { timestampMs: 22000, powerWatts: 200, cadenceRpm: 80, targetWatts: 200 },
  ]

  expect(
    judgeCompliance({ samples, challengeStartMs: 0, targetChangeTimesMs: [10000, 20000] }),
  ).toEqual({ outcome: 'pass', compliance: 1 })
})
