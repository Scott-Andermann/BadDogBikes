import { analyzeErgTrace } from './erg-trace'

const criteria = {
  toleranceWatts: 5,
  minimumObservations: 3,
  minimumDurationMs: 1000,
  maximumGapMs: 600,
}

const write = (atMs: number, watts: number) => ({
  atMs,
  watts,
  indication: { atMs: atMs + 100, success: true },
})

const power = (atMs: number, watts: number | null) => ({ atMs, watts })

test('measures sustained rise and fall from their writes and summarizes each direction', () => {
  const result = analyzeErgTrace(
    [write(0, 150), write(2000, 200), write(5000, 150), write(8000, 200)],
    [
      power(2200, 200),
      power(2500, 206),
      power(2800, 195),
      power(3300, 205),
      power(3800, 200),
      power(5200, 200),
      power(5500, 150),
      power(6000, 150),
      power(6500, 150),
      power(8200, 200),
      power(8700, 200),
      power(9200, 200),
    ],
    criteria,
  )
  expect(result).toMatchObject({
    transitions: [
      { direction: 'rise', status: 'settled', latencyMs: 1800 },
      { direction: 'fall', status: 'settled', latencyMs: 1500 },
      { direction: 'rise', status: 'settled', latencyMs: 1200 },
    ],
    rise: { n: 2, medianMs: 1500, rangeMs: [1200, 1800] },
    fall: { n: 1, medianMs: 1500, rangeMs: [1500, 1500] },
  })
})

test('breaks observation runs on missing power or a telemetry gap and ends them at the next write', () => {
  const result = analyzeErgTrace(
    [write(0, 150), write(1000, 200), write(5500, 150)],
    [
      power(1100, 200),
      power(1600, 200),
      power(2000, null),
      power(2100, 200),
      power(3100, 200),
      power(3600, 200),
      power(4500, 200),
      power(5000, 200),
      power(5500, 200),
    ],
    criteria,
  )
  expect(result.rise).toEqual({ n: 0, medianMs: null, rangeMs: null })
  expect(result.transitions[0]).toMatchObject({ direction: 'rise', status: 'never-settled' })
})

test('keeps missing, rejected, and late confirmations out of the latency summary', () => {
  const result = analyzeErgTrace(
    [
      write(0, 150),
      { atMs: 1000, watts: 200 },
      { atMs: 3000, watts: 200, indication: { atMs: 3100, success: false } },
      { atMs: 5000, watts: 200, indication: { atMs: 7000, success: true } },
      write(7000, 200),
    ],
    [power(1100, 200), power(1600, 200), power(2100, 200)],
    criteria,
  )
  expect(result.transitions.map(({ status }) => status)).toEqual([
    'unconfirmed',
    'unconfirmed',
    'unconfirmed',
    'never-settled',
  ])
  expect(result.rise.n).toBe(0)
})
