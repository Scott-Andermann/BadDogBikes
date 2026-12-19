import { describe, expect, it } from 'vitest'
import { createRamp, estimateFtp, ftpLimits, rampResult, rampTarget, stepRamp, validFtp, type RampState } from './rampTest'

/** Rides the ramp with the exact watts a rider makes at each moment, until it ends or `minutes` pass. */
const ride = (watts: (t: number) => number, minutes = 40) => {
  let s: RampState = createRamp({ legsFtp: 250 })
  while (!s.over && s.t < minutes * 60) s = stepRamp(s, 1, { watts: watts(s.t) })
  return s
}
const simulate = (legsFtp: number, pedaling: (t: number) => boolean = () => true) => {
  let s = createRamp({ legsFtp })
  while (!s.over && s.t < 3600) s = stepRamp(s, 0.6, { pedaling: pedaling(s.t) })
  return s
}

describe('Ramp Test steps', () => {
  it('starts at 100 W and rises 20 W each full minute', () => {
    expect([0, 59.9, 60, 605].map(rampTarget)).toEqual([100, 100, 120, 300])
  })
})

describe('Ramp Test result', () => {
  it('is 75% of the best minute: holding every step through 280 W gives 210 W', () => {
    const s = ride((t) => (t < 600 ? rampTarget(t) : 100))
    expect(s.over).toBe(true)
    expect(rampResult(s)).toEqual({ bestMinuteWatts: 280, ftp: 210 })
  })

  it('counts part of a step: failing 30 s into 300 W gives the best minute across both steps', () => {
    const s = ride((t) => (t < 630 ? rampTarget(t) : 0))
    expect(rampResult(s)).toEqual({ bestMinuteWatts: 290, ftp: 218 })
  })

  it('a dip under 10 s does not end the test, and two short dips do not add up', () => {
    const dips = (t: number) => ((t >= 90 && t < 98) || (t >= 100 && t < 108) ? 0 : rampTarget(t))
    expect(ride(dips, 4).over).toBe(false)
  })

  it('riding at 85% of the step still holds on; just under it does not', () => {
    expect(ride((t) => rampTarget(t) * 0.85, 4).over).toBe(false)
    expect(ride((t) => rampTarget(t) * 0.84, 4).over).toBe(true)
  })

  it('gives no FTP when the rider stops before finishing a minute', () => {
    expect(rampResult(ride(() => 0))).toBeNull()
  })
})

describe('simulated rider', () => {
  it('tires on the ramp by itself, at about its own FTP', () => {
    for (const legsFtp of [160, 265, 380]) {
      const { ftp } = rampResult(simulate(legsFtp))!
      expect(Math.abs(ftp - legsFtp) / legsFtp).toBeLessThan(0.08)
    }
  })

  it('stopping early ends the test with a lower FTP, and the Pacer pulls away', () => {
    const quit = simulate(265, (t) => t < 300)
    expect(rampResult(quit)!.ftp).toBeLessThan(200)
    expect(quit.pacerGap).toBeGreaterThan(5)
  })
})

describe('FTP entry', () => {
  it('estimates 2.5 W per kg', () => {
    expect(estimateFtp(80)).toBe(200)
    expect(estimateFtp(72.5)).toBe(181)
  })

  it('refuses values that would break every Plan', () => {
    for (const bad of [NaN, Infinity, 0, -200, ftpLimits.min - 1, ftpLimits.max + 1]) expect(validFtp(bad)).toBe(false)
    expect(validFtp(250)).toBe(true)
  })
})
