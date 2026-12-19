import { describe, expect, it } from 'vitest'
import type { RouteLayout } from '../race/routes'
import { startRoute, type RouteState } from '../route/routeSim'
import { demoStep, demoTick, fastFactor } from './routeDemo'

const pedal = { pedaling: true, push: false }

const layout: RouteLayout = {
  id: 'route-test', name: 'Test', lengthMeters: 900, climbMeters: 0, stepMeters: 10, slopes: Array(90).fill(0),
  traps: [{ id: 'trap-1', brakeMeters: 300, cornerMeters: 380, exitMeters: 400, targetKmh: 28 }],
}
const start = (): RouteState => ({ ...startRoute(layout, { ftp: 250, riderKg: 75 }), speed: 45 / 3.6, power: 187 })

describe('demo clock', () => {
  it('runs five steps per tick at ×5 on open road, one at ×1', () => {
    expect(demoStep(start(), pedal, true).seconds).toBeCloseTo(fastFactor * demoTick, 6)
    expect(demoStep(start(), pedal, false).seconds).toBeCloseTo(demoTick, 6)
  })

  it('drops to ×1 near a Speed Trap, and never fast-forwards through the braking zone', () => {
    let s = start()
    let slowTicks = 0
    for (let i = 0; i < 400 && !s.finished; i++) {
      const before = s
      s = demoStep(s, pedal, true)
      // From the warning until the corner ends, so the zone from 300 m to the corner at 380 m is inside it.
      if (before.meters >= 300 && before.meters < 380) {
        expect(s.seconds - before.seconds).toBeCloseTo(demoTick, 6)
        slowTicks++
      }
    }
    expect(slowTicks).toBeGreaterThan(10)
    expect(s.traps.results).toHaveLength(1)
  })

  it('judges the trap once and finishes at about the same time as ×1', () => {
    const run = (fast: boolean) => {
      let s = start()
      for (let i = 0; i < 4000 && !s.finished; i++) s = demoStep(s, pedal, fast)
      return s
    }
    const fast = run(true)
    expect(fast.finished).toBe(true)
    expect(fast.traps.results).toHaveLength(1)
    expect(Math.abs(fast.seconds - run(false).seconds)).toBeLessThan(0.6)
  })
})
