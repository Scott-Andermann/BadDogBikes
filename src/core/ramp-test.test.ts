import {
  estimateFtp,
  rampStepTargetWatts,
  resolveFtp,
  scoreRampTest,
  type RampSample,
} from './ramp-test'

describe('estimateFtp', () => {
  test('is weight x 2.5 W/kg rounded to whole watts', () => {
    expect(estimateFtp(80)).toBe(200)
    expect(estimateFtp(72.5)).toBe(181) // 181.25
    expect(estimateFtp(70.2)).toBe(176) // 175.5 rounds up
  })

  test.each([0, -70, NaN, Infinity])('rejects weight %p', (weight) => {
    expect(() => estimateFtp(weight)).toThrow()
  })
})

describe('rampStepTargetWatts', () => {
  test('starts at 100 W and rises 20 W each full minute', () => {
    expect(rampStepTargetWatts(0)).toBe(100)
    expect(rampStepTargetWatts(59_999)).toBe(100)
    expect(rampStepTargetWatts(60_000)).toBe(120)
    expect(rampStepTargetWatts(10 * 60_000 + 5_000)).toBe(300)
  })

  test('rejects negative or non-finite time', () => {
    expect(() => rampStepTargetWatts(-1)).toThrow()
    expect(() => rampStepTargetWatts(NaN)).toThrow()
  })
})

// One sample per second; `watts(elapsedMs)` decides what the rider produces.
function ride(seconds: number, watts: (elapsedMs: number) => number): RampSample[] {
  return Array.from({ length: seconds }, (_, s) => ({
    elapsedMs: s * 1000,
    watts: watts(s * 1000),
  }))
}

describe('scoreRampTest', () => {
  test('holds every step through 280 W, then collapses: FTP is 75% of 280 W', () => {
    // Steps 1-10 (100..280 W) matched exactly; from minute 10 the rider drops to 100 W.
    const samples = ride(10 * 60 + 30, (t) => (t < 10 * 60_000 ? rampStepTargetWatts(t) : 100))
    const result = scoreRampTest(samples)
    expect(result).toEqual({ failedAtMs: 10 * 60_000, bestMinuteWatts: 280, ftpWatts: 210 })
  })

  test('is not over while the rider keeps within the shortfall tolerance', () => {
    const samples = ride(5 * 60, (t) => rampStepTargetWatts(t) * 0.9)
    expect(scoreRampTest(samples)).toBeNull()
  })

  test('a brief dip shorter than 10 s does not end the test', () => {
    const samples = ride(3 * 60, (t) => (t >= 90_000 && t < 99_000 ? 0 : rampStepTargetWatts(t)))
    expect(scoreRampTest(samples)).toBeNull()
  })

  test('a dip recovered before 10 s resets the sustained-shortfall clock', () => {
    const samples = ride(3 * 60, (t) =>
      (t >= 90_000 && t < 98_000) || (t >= 100_000 && t < 108_000) ? 0 : rampStepTargetWatts(t),
    )
    expect(scoreRampTest(samples)).toBeNull()
  })

  test('power at exactly 85% of target is not a shortfall', () => {
    const samples = ride(3 * 60, (t) => rampStepTargetWatts(t) * 0.85)
    expect(scoreRampTest(samples)).toBeNull()
  })

  test('failure on a step uses that step target, not an earlier one', () => {
    // Rider holds 100 W flat: fine for minute 1 (100 W target) but short once target is 120 W+.
    const result = scoreRampTest(ride(3 * 60, () => 100))
    expect(result?.failedAtMs).toBe(60_000) // 100 < 0.85*120 = 102 from minute 1
  })

  test('reports no FTP when the rider fails before completing one full minute', () => {
    const samples = ride(40, () => 0)
    expect(scoreRampTest(samples)).toEqual({ failedAtMs: 0, bestMinuteWatts: null, ftpWatts: null })
  })
})

describe('resolveFtp', () => {
  test('accepting adopts the proposed FTP for future Plans', () => {
    expect(resolveFtp({ currentFtp: 200, proposedFtp: 210, decision: 'accept' })).toBe(210)
  })

  test('rejecting keeps the current FTP', () => {
    expect(resolveFtp({ currentFtp: 200, proposedFtp: 150, decision: 'reject' })).toBe(200)
  })
})
