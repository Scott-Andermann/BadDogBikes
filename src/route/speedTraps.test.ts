import { sim } from '../game/challengeSim'
import type { RouteLayout, SpeedTrap } from '../race/routes'
import { finishSeconds, startRoute, stepRoute, type RouteState } from './routeSim'
import { nearTrap, penaltySeconds, trainerLoad, trapPenalty, trapView } from './speedTraps'

type Input = { pedaling: boolean; push: boolean }
const pedal: Input = { pedaling: true, push: false }
const coast: Input = { pedaling: false, push: false }

/** The spec's zone length: slow from the approach speed at 1 m/s², plus 1.5 s. */
const zone = (approachKmh: number, targetKmh: number) =>
  ((approachKmh / 3.6) ** 2 - (targetKmh / 3.6) ** 2) / 2 + (1.5 * approachKmh) / 3.6

const trap = (n: number, brakeMeters: number, cornerMeters: number, targetKmh = 28): SpeedTrap => ({
  id: `trap-${n}`,
  brakeMeters,
  cornerMeters,
  exitMeters: cornerMeters + 20,
  targetKmh,
})

const road = (traps: SpeedTrap[], slope = 0, lengthMeters = 800): RouteLayout => ({
  id: 'route-test',
  name: 'Test',
  lengthMeters,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: Math.ceil(lengthMeters / 10) }, () => slope),
  traps,
})

const at = (layout: RouteLayout, over: Partial<RouteState> = {}): RouteState => ({
  ...startRoute(layout, { ftp: 250, riderKg: 75 }),
  ...over,
})

/** Steps until `stop` is true or the Ride ends, handing every state to `watch`. */
function ride(
  s: RouteState,
  input: Input,
  watch: (s: RouteState) => void = () => {},
  seconds = 120,
  dt = 0.1,
): RouteState {
  for (let t = 0; t < seconds && !s.finished; t += dt) {
    s = stepRoute(s, dt, input)
    watch(s)
  }
  return s
}

describe('Speed Trap judging', () => {
  it('coasting from 45 km/h into a 28 km/h trap clears it before the corner', () => {
    const corner = 300
    const layout = road([trap(1, corner - zone(45, 28), corner)])
    let judgedAt = -1
    const end = ride(at(layout, { speed: 45 / 3.6 }), coast, (s) => {
      if (judgedAt < 0 && s.traps.results.length) judgedAt = s.meters
    })
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]).toMatchObject({ index: 0, cleared: true, penaltySeconds: 0 })
    expect(end.traps.results[0]!.speedKmh).toBeLessThanOrEqual(28)
    expect(judgedAt).toBeGreaterThan(layout.traps[0]!.brakeMeters)
    expect(judgedAt).toBeLessThan(corner)
  })

  it('coasting from 70 km/h down a 15% descent still clears it, because the brake cancels gravity', () => {
    const corner = 600
    const layout = road([trap(1, corner - zone(80, 28), corner)], -0.15, 900)
    const end = ride(at(layout, { speed: 70 / 3.6 }), coast)
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]).toMatchObject({ cleared: true, penaltySeconds: 0 })
  })

  it('clears a trap on a 25% road too, where gravity alone out-pulls the brake', () => {
    const corner = 700
    const layout = road([trap(1, corner - zone(80, 28), corner)], -0.25, 1000)
    const end = ride(at(layout, { speed: 70 / 3.6 }), coast)
    expect(end.traps.results).toMatchObject([{ cleared: true, penaltySeconds: 0 }])
  })

  it('pedaling at 75% FTP through it from 45 km/h busts it with the spec penalty', () => {
    const layout = road([trap(1, 100, 170)])
    const end = ride(at(layout, { speed: 45 / 3.6, power: 187 }), pedal)
    const [r] = end.traps.results
    expect(r).toMatchObject({ index: 0, cleared: false })
    expect(r!.speedKmh).toBeGreaterThan(29)
    expect(r!.penaltySeconds).toBeCloseTo(Math.min(10, 2 + 0.5 * (r!.speedKmh - 28)), 6)
    expect(penaltySeconds(end)).toBe(r!.penaltySeconds)
  })

  it('caps the penalty at 10 s and forgives 1 km/h', () => {
    expect(trapPenalty(0.4)).toBe(0)
    expect(trapPenalty(1)).toBe(0)
    expect(trapPenalty(3)).toBe(3.5)
    expect(trapPenalty(60)).toBe(10)
  })

  it('judges a trap once, even if the rider speeds up again before the corner', () => {
    const layout = road([trap(1, 100, 230)])
    let brakedAfterClear = false
    const end = ride(at(layout, { meters: 95, speed: 45 / 3.6 }), coast, undefined, 6)
    expect(end.meters).toBeLessThan(230)
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]!.cleared).toBe(true)
    ride(
      end,
      { pedaling: true, push: true },
      (s) => {
        if (trainerLoad(s).mode === 'brake') brakedAfterClear = true
      },
      30,
    )
    expect(brakedAfterClear).toBe(false)
    const after = ride(end, { pedaling: true, push: true }, undefined, 30)
    expect(after.traps.results).toHaveLength(1)
    expect(penaltySeconds(after)).toBe(0)
  })

  it('a rider already under the target is cleared and never feels the brake', () => {
    const layout = road([trap(1, 100, 170)])
    let braked = false
    const end = ride(
      at(layout, { meters: 90, speed: 20 / 3.6 }),
      pedal,
      (s) => {
        if (trainerLoad(s).mode === 'brake') braked = true
      },
      15,
    )
    expect(braked).toBe(false)
    expect(end.meters).toBeGreaterThan(170)
    expect(end.traps.results).toMatchObject([{ index: 0, cleared: true, penaltySeconds: 0 }])
  })

  it('a trap that starts at 0 m is judged from a standing start', () => {
    const layout = road([trap(1, 0, 20)])
    const end = ride(at(layout), pedal, undefined, 10)
    expect(end.traps.results).toMatchObject([{ index: 0, cleared: true }])
  })

  it('coasting to a stop inside a zone releases the brake', () => {
    const layout = road([trap(1, 100, 200)], 0.1)
    const stopped = at(layout, { meters: 120, speed: 0 })
    expect(trainerLoad(stopped)).toEqual({ mode: 'slope', slope: 0.1 })
    const end = ride(stopped, coast, (s) => expect(trainerLoad(s).mode).toBe('slope'), 5)
    expect(end.traps.results).toMatchObject([{ cleared: true, speedKmh: 0 }])
  })

  it('judges a zone and corner crossed inside one long step exactly once, and both of two close traps', () => {
    const one = road([trap(1, 50, 70)])
    const big = stepRoute(at(one, { meters: 10, speed: 20 }), 5, coast)
    expect(big.meters).toBeGreaterThan(90)
    expect(big.traps.results).toHaveLength(1)
    expect(stepRoute(big, 5, coast).traps.results).toHaveLength(1)

    const two = road([trap(1, 50, 70), trap(2, 90, 110)])
    const both = stepRoute(at(two, { meters: 10, speed: 20 }), 6, pedal)
    expect(both.traps.results.map((r) => r.index)).toEqual([0, 1])
  })

  it('judges separate traps separately and adds every penalty to the finish time', () => {
    const layout = road([trap(1, 50, 120, 20), trap(2, 220, 290, 20)], 0, 500)
    const end = ride(at(layout, { speed: 45 / 3.6, power: 187 }), pedal)
    expect(end.finished).toBe(true)
    const [a, b] = end.traps.results
    expect(end.traps.results.map((r) => r.index)).toEqual([0, 1])
    expect(a!.cleared || b!.cleared).toBe(false)
    expect(penaltySeconds(end)).toBeCloseTo(a!.penaltySeconds + b!.penaltySeconds, 9)
    expect(penaltySeconds(end)).toBeGreaterThan(4)
    expect(finishSeconds(end)).toBeCloseTo(end.seconds + a!.penaltySeconds + b!.penaltySeconds, 9)
  })
})

describe('trainer load', () => {
  it('brakes up to full over 1.5 s while the rider is over the target, then goes back to the slope on the step that reaches it', () => {
    const layout = road([trap(1, 100, 400)], -0.02)
    const samples: { since: number; level: number }[] = []
    let first = -1
    let before = trainerLoad(at(layout))
    let release: {
      before: ReturnType<typeof trainerLoad>
      after: ReturnType<typeof trainerLoad>
    } | null = null
    ride(at(layout, { speed: 60 / 3.6 }), coast, (s) => {
      const load = trainerLoad(s)
      if (load.mode === 'brake') {
        if (first < 0) first = s.seconds
        samples.push({ since: s.seconds - first, level: load.level })
      } else if (before.mode === 'brake' && !release) release = { before, after: load }
      before = load
    })
    expect(samples.length).toBeGreaterThan(15)
    for (const { since, level } of samples.filter((x) => x.since <= 1.5))
      expect(level).toBeCloseTo(since / 1.5, 1)
    expect(Math.max(...samples.map((x) => x.level))).toBe(1)
    expect(samples.every((x, i) => i === 0 || x.level >= samples[i - 1]!.level)).toBe(true)
    expect(release!.after).toEqual({ mode: 'slope', slope: -0.02 })
  })

  it('limits the slope it sends the trainer to what the trainer can simulate', () => {
    expect(trainerLoad(at(road([], 0.25)))).toEqual({ mode: 'slope', slope: sim.maxSlope })
    expect(trainerLoad(at(road([], -0.25)))).toEqual({ mode: 'slope', slope: -sim.maxSlope })
  })
})

describe('what the screen shows', () => {
  const layout = road([trap(1, 200, 270, 28), trap(2, 500, 560, 24)])
  const where = (meters: number, speed = 12, over: Partial<RouteState> = {}) =>
    at(layout, { meters, speed, ...over })

  it('warns from 5 s before the zone, by speed, and at least 50 m', () => {
    expect(trapView(where(100, 12)).state).toBe('none')
    expect(trapView(where(139, 12)).state).toBe('none') // 61 m out, warns at 5 s × 12 m/s = 60 m
    expect(trapView(where(141, 12))).toMatchObject({
      state: 'warn',
      targetKmh: 28,
      metersToCorner: 129,
    })
    expect(trapView(where(100, 20)).state).toBe('warn') // 5 s × 20 m/s = 100 m
    expect(trapView(where(149, 1)).state).toBe('none') // slow: still 50 m minimum
    expect(trapView(where(151, 1)).state).toBe('warn')
  })

  it('near a trap from that warning until the corner ends', () => {
    expect(nearTrap(where(100, 12))).toBe(false)
    expect(nearTrap(where(141, 12))).toBe(true)
    expect(nearTrap(where(240, 12, { traps: { next: 0, brakingSince: 0, results: [] } }))).toBe(
      true,
    )
    expect(
      nearTrap(
        where(289, 12, {
          traps: {
            next: 1,
            brakingSince: null,
            results: [{ index: 0, cleared: true, penaltySeconds: 0, speedKmh: 27, at: 5 }],
          },
        }),
      ),
    ).toBe(true)
    expect(
      nearTrap(
        where(291, 12, {
          seconds: 30,
          traps: {
            next: 1,
            brakingSince: null,
            results: [{ index: 0, cleared: true, penaltySeconds: 0, speedKmh: 27, at: 5 }],
          },
        }),
      ),
    ).toBe(false)
  })

  it('shows braking in the zone and a result until the corner ends or 2.5 s pass, whichever is later', () => {
    expect(
      trapView(where(230, 12, { traps: { next: 0, brakingSince: 3, results: [] }, seconds: 4 })),
    ).toMatchObject({ state: 'braking', targetKmh: 28, metersToCorner: 40 })

    const busted = {
      next: 1,
      brakingSince: null,
      results: [{ index: 0, cleared: false, penaltySeconds: 6.5, speedKmh: 37, at: 10 }],
    }
    expect(trapView(where(271, 12, { traps: busted, seconds: 10 }))).toMatchObject({
      state: 'busted',
      penaltySeconds: 6.5,
      targetKmh: 28,
    })
    expect(trapView(where(285, 12, { traps: busted, seconds: 20 })).state).toBe('busted') // still in the corner
    expect(trapView(where(300, 12, { traps: busted, seconds: 12 })).state).toBe('busted') // out, but under 2.5 s
    expect(trapView(where(300, 12, { traps: busted, seconds: 13 })).state).toBe('none')

    const cleared = {
      ...busted,
      results: [{ index: 0, cleared: true, penaltySeconds: 0, speedKmh: 27, at: 10 }],
    }
    expect(trapView(where(250, 12, { traps: cleared, seconds: 10.5 })).state).toBe('cleared')
  })
})
