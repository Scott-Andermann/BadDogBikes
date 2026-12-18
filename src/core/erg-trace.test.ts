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

const riseStatus = (
  observations: ReturnType<typeof power>[],
  writes = [write(0, 150), write(1000, 200)],
) => analyzeErgTrace(writes, observations, criteria).transitions[0]?.status

test('a repeat write of the same target does not truncate the settling window', () => {
  const observations = [power(1200, 200), power(1700, 200), power(2200, 200), power(2700, 200)]
  const repeated = [write(0, 150), write(1000, 200), write(1800, 200)]
  expect(riseStatus(observations, repeated)).toBe('settled')
  expect(riseStatus(observations)).toBe('settled')
})

test('unsorted writes and observations give the same result as sorted ones', () => {
  const writes = [write(0, 150), write(1000, 200), write(1800, 200)]
  const observations = [power(1200, 200), power(1700, 200), power(2200, 200), power(2700, 200)]
  expect(analyzeErgTrace([...writes].reverse(), [...observations].reverse(), criteria)).toEqual(
    analyzeErgTrace(writes, observations, criteria),
  )
})

test('tolerance band edge is inclusive', () => {
  const at = (watts: number) => [power(1100, watts), power(1600, watts), power(2100, watts)]
  expect(riseStatus(at(205))).toBe('settled')
  expect(riseStatus(at(205.01))).toBe('never-settled')
})

test('minimum duration is inclusive', () => {
  expect(riseStatus([power(1100, 200), power(1600, 200), power(2100, 200)])).toBe('settled')
  expect(riseStatus([power(1100, 200), power(1600, 200), power(2099, 200)])).toBe('never-settled')
})

test('maximum gap is inclusive', () => {
  expect(riseStatus([power(1100, 200), power(1700, 200), power(2100, 200)])).toBe('settled')
  expect(riseStatus([power(1100, 200), power(1701, 200), power(2101, 200)])).toBe('never-settled')
})
