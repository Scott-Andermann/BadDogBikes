import { evaluateCompliance } from '../compliance'

const TARGET = 200

function makeSamples(count: number, powerFraction: number, cadence = 90) {
  return Array.from({ length: count }, () => ({
    powerWatts: TARGET * powerFraction,
    targetWatts: TARGET,
    cadenceRpm: cadence,
  }))
}

describe('evaluateCompliance', () => {
  it('passes when all samples are on target', () => {
    const result = evaluateCompliance(makeSamples(100, 1.0))
    expect(result.pass).toBe(true)
    expect(result.complianceRatio).toBe(1)
    expect(result.collapseDetected).toBe(false)
  })

  it('fails when too many samples fall below target', () => {
    const result = evaluateCompliance([...makeSamples(50, 1.0), ...makeSamples(50, 0.0)])
    expect(result.pass).toBe(false)
    expect(result.complianceRatio).toBe(0.5)
  })

  it('fails when cadence collapses even if power is good', () => {
    const result = evaluateCompliance([
      ...makeSamples(99, 1.0, 90),
      ...makeSamples(1, 1.0, 59), // below 60 rpm floor
    ])
    expect(result.pass).toBe(false)
    expect(result.collapseDetected).toBe(true)
    expect(result.complianceRatio).toBe(1)
  })

  it('passes at exactly the compliance threshold', () => {
    const result = evaluateCompliance([...makeSamples(90, 1.0), ...makeSamples(10, 0.5)])
    expect(result.pass).toBe(true)
    expect(result.complianceRatio).toBe(0.9)
  })

  it('fails one sample short of the compliance threshold', () => {
    const result = evaluateCompliance([...makeSamples(89, 1.0), ...makeSamples(11, 0.5)])
    expect(result.pass).toBe(false)
    expect(result.complianceRatio).toBeCloseTo(0.89)
  })

  it('returns a fail result for empty samples', () => {
    const result = evaluateCompliance([])
    expect(result.pass).toBe(false)
    expect(result.complianceRatio).toBe(0)
    expect(result.collapseDetected).toBe(false)
  })
})
