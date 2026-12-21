import { routeById, routes, type RouteLayout, type SpeedTrap } from '../race/routes'
import { routeFrame } from '../race/protocol'
import { startRoute, stepRoute, type RouteState } from './routeSim'
import {
  createTrapCueTracker,
  judgeTraps,
  nearTrap,
  stopCue,
  trapSigns,
  trapApproach,
  trapView,
  wallUp,
} from './speedTraps'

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
  it('coasting from 45 km/h into a 28 km/h trap clears it, judged as the rider enters the corner', () => {
    const corner = 300
    const layout = road([trap(1, corner - zone(45, 28), corner)])
    let judgedAt = -1
    const end = ride(at(layout, { speed: 45 / 3.6 }), coast, (s) => {
      if (judgedAt < 0 && s.traps.results.length) judgedAt = s.meters
    })
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]).toMatchObject({ index: 0, cleared: true, spill: null })
    expect(end.traps.results[0]!.speedKmh).toBeLessThanOrEqual(28)
    expect(judgedAt).toBeGreaterThanOrEqual(corner)
    expect(judgedAt).toBeLessThan(corner + 1)
  })

  it('coasting from 70 km/h down a 15% descent still clears it, because the brake cancels gravity', () => {
    const corner = 600
    const layout = road([trap(1, corner - zone(80, 28), corner)], -0.15, 900)
    const end = ride(at(layout, { speed: 70 / 3.6 }), coast)
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]).toMatchObject({ cleared: true, spill: null })
  })

  it('clears a trap on a 25% road too, where gravity alone out-pulls the brake', () => {
    const corner = 700
    const layout = road([trap(1, corner - zone(80, 28), corner)], -0.25, 1000)
    const end = ride(at(layout, { speed: 70 / 3.6 }), coast)
    expect(end.traps.results).toMatchObject([{ cleared: true, spill: null }])
  })

  it.each(routes)(
    'costs more time to ride through the traps of $name, at any excess, than to brake for them',
    (route) => {
      /** Takes every corner `over` km/h too fast; all of them at full speed for Infinity. */
      const finish = (over: number) => {
        let s = startRoute(route, { ftp: 250, riderKg: 90 })
        while (!s.finished) {
          const cue = stopCue(s)
          const slowEnough = cue?.kind !== 'repair' && cue && s.speed * 3.6 <= cue.targetKmh + over
          s = stepRoute(s, 0.1, cue && cue.kind !== 'soon' && !slowEnough ? coast : pedal)
        }
        return s.seconds
      }
      const braking = finish(0)
      for (const over of [3, 9, 16, 25]) expect(finish(over)).toBeGreaterThan(braking)
      expect(finish(80)).toBeGreaterThan(braking + 10)
    },
  )

  it('brakes late enough to reach the target near the corner, not at the start of a long zone', () => {
    const layout = road([trap(1, 100, 300)])
    let slowAt = -1
    let s = at(layout, { meters: 60, speed: 40 / 3.6, power: 187 })
    while (s.traps.results.length === 0) {
      s = stepRoute(s, 0.1, trapView(s).state === 'braking' ? coast : pedal)
      if (slowAt < 0 && s.speed * 3.6 <= 28.05) slowAt = s.meters
      if (slowAt >= 0) break
    }
    expect(slowAt).toBeGreaterThan(260)
    expect(slowAt).toBeLessThan(300)
  })

  it('busts a rider who reached the target in the zone but sped up again before the corner', () => {
    const layout = road([trap(1, 100, 230)])
    let braked = false
    const slow = at(layout, { meters: 150, speed: 27 / 3.6 })
    const end = ride(slow, { pedaling: true, push: true }, (s) => {
      if (trapView(s).state === 'braking') braked = true
    })
    expect(braked).toBe(true) // the brake comes back on, but pushing overrides it
    expect(end.traps.results).toMatchObject([{ index: 0, cleared: false }])
    expect(end.traps.results[0]!.speedKmh).toBeGreaterThan(29)
  })

  it('judges every trap again on each lap, and none past the finish', () => {
    // The first zone starts before the line, and the last corner ends after it.
    const layout: RouteLayout = {
      ...road([trap(1, -40, 15, 20), trap(2, 300, 390, 20)], 0, 400),
      loop: true,
    }
    const start = { ...startRoute(layout, { ftp: 250, riderKg: 75 }, 3) }
    expect(trapView(start)).toMatchObject({ state: 'ready', targetKmh: 20 })
    const entered: number[] = []
    const end = ride(
      start,
      pedal,
      (s) => {
        if (s.traps.results.length > entered.length) entered.push(s.meters)
      },
      400,
    )
    expect(end.finished).toBe(true)
    expect(end.traps.results.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5])
    ;[15, 390, 415, 790, 815, 1190].forEach((corner, i) => {
      expect(entered[i]).toBeGreaterThanOrEqual(corner)
      expect(entered[i]).toBeLessThan(corner + 2)
    })
    expect(end.traps.results[0]!.cleared).toBe(true) // from a standing start
    expect(end.traps.results[3]!.cleared).toBe(false) // at speed, a lap later
  })

  it('judges a trap once', () => {
    const layout = road([trap(1, 100, 140)])
    let brakedAfterClear = false
    const end = ride(at(layout, { meters: 50, speed: 45 / 3.6 }), coast, undefined, 14)
    expect(end.meters).toBeGreaterThan(140)
    expect(end.traps.results).toHaveLength(1)
    expect(end.traps.results[0]!.cleared).toBe(true)
    ride(
      end,
      { pedaling: true, push: true },
      (s) => {
        if (trapView(s).state === 'braking') brakedAfterClear = true
      },
      30,
    )
    expect(brakedAfterClear).toBe(false)
    const after = ride(end, { pedaling: true, push: true }, undefined, 30)
    expect(after.traps.results).toHaveLength(1)
    expect(after.traps.spill ?? null).toBeNull()
  })

  it('a rider already under the target is cleared and never feels the brake', () => {
    const layout = road([trap(1, 100, 170)])
    let braked = false
    const end = ride(
      at(layout, { meters: 90, speed: 20 / 3.6 }),
      pedal,
      (s) => {
        if (trapView(s).state === 'braking') braked = true
      },
      15,
    )
    expect(braked).toBe(false)
    expect(end.meters).toBeGreaterThan(170)
    expect(end.traps.results).toMatchObject([{ index: 0, cleared: true, spill: null }])
  })

  it('a trap that starts at 0 m is judged from a standing start', () => {
    const layout = road([trap(1, 0, 20)])
    const end = ride(at(layout), pedal, undefined, 10)
    expect(end.traps.results).toMatchObject([{ index: 0, cleared: true }])
  })

  it('coasting to a stop inside a zone releases the brake', () => {
    const layout = road([trap(1, 100, 200)], 0.1)
    const braking = { next: 0, brakingSince: 0, results: [] }
    expect(trapView(at(layout, { meters: 190, speed: 10, seconds: 2, traps: braking })).state).toBe(
      'braking',
    )
    const stopped = at(layout, { meters: 190, speed: 0 })
    const end = ride(stopped, coast, (s) => expect(trapView(s).state).not.toBe('braking'), 5)
    expect(end.traps.results).toEqual([]) // nothing is judged until the corner
  })

  it('judges a zone and corner crossed inside one long step exactly once, and both of two close traps', () => {
    const one = road([trap(1, 50, 70)])
    const big = stepRoute(at(one, { meters: 10, speed: 20 }), 5, coast)
    expect(big.meters).toBeGreaterThan(70)
    expect(big.traps.results).toHaveLength(1)
    expect(stepRoute(big, 5, coast).traps.results).toHaveLength(1)

    const two = road([trap(1, 50, 70, 75), trap(2, 90, 110, 75)])
    const both = stepRoute(at(two, { meters: 10, speed: 20 }), 6, pedal)
    expect(both.traps.results.map((r) => r.index)).toEqual([0, 1])
    expect(both.traps.results.every((r) => r.cleared)).toBe(true)
  })
})

describe('a Spill', () => {
  const corner = 100
  /** One step across a corner with a 28 km/h target. */
  const enter = (kmh: number, layout = road([trap(1, 50, corner)])) =>
    stepRoute(at(layout, { meters: corner - 0.1, speed: kmh / 3.6 }), 0.1, coast)

  it('gets worse the further over the target the rider is', () => {
    expect(enter(28.9).traps.spill ?? null).toBeNull()
    expect(enter(33).traps.spill!.kind).toBe('fishtail')
    expect(enter(39).traps.spill!.kind).toBe('spinout')
    expect(enter(47).traps.spill!.kind).toBe('wipeout')
    const issues = new Set([60, 60.001, 60.002, 60.003].map((v) => enter(v).traps.spill!.kind))
    expect(issues).toEqual(new Set(['flat', 'chain']))
  })

  it('slows every kind to less than braking would have, whatever the rider does', () => {
    for (const kmh of [33, 39, 47, 60]) {
      let s = enter(kmh)
      let slowest = Infinity
      for (let i = 0; i < 40; i++) {
        s = stepRoute(s, 0.1, pedal)
        slowest = Math.min(slowest, s.speed * 3.6)
      }
      expect(slowest).toBeLessThan(28 * 0.7)
    }
  })

  it('only repairs the bike while the pedals are still', () => {
    const broken = ride(enter(60), pedal, undefined, 60)
    expect(broken.speed).toBe(0)
    expect(stopCue(broken)).toMatchObject({ kind: 'repair', seconds: 15, pedaling: true })
    const half = ride(broken, coast, undefined, 10)
    expect(stopCue(half)).toMatchObject({ kind: 'repair', pedaling: false })
    expect(ride(half, pedal, undefined, 20).speed).toBe(0) // paused, not started again
    const fixed = ride(half, coast, undefined, 8)
    expect(fixed.traps.spill).toBeNull()
    expect(ride(fixed, pedal, undefined, 5).speed).toBeGreaterThan(2)
  })

  it('carries through a second corner without starting again', () => {
    const s = ride(enter(60, road([trap(1, 50, corner), trap(2, 101, 103)])), coast, undefined, 1)
    expect(s.traps.results).toHaveLength(2)
    expect(s.traps.spill!.age).toBeGreaterThan(0.9)
    expect(s.traps.results[1]!.spill).toBe(s.traps.spill!.kind)
    expect(routeFrame(s, false).spillTrap).toBe(1)
  })

  it('can slide across the finish line', () => {
    const s = ride(enter(60, road([trap(1, 50, corner)], 0, 105)), coast, undefined, 5)
    expect(s.finished).toBe(true)
  })

  it('leaves the trainer unbraked, and says what happened until the rider is up', () => {
    const s = ride(enter(60, road([trap(1, 50, corner), trap(2, 110, 125)])), coast, undefined, 10)
    expect(wallUp(s)).toBe(false)
    expect(trapView(s)).toMatchObject({ state: 'busted', spill: s.traps.spill!.kind })
  })
})

describe("the trainer's brake", () => {
  /** A wheel that slows as measured: 1 m/s² at the wall, which arrives 1.7 s after it is sent and lifts after 2.3 s. */
  const follow = (startKmh: number, targetKmh: number, meters = 150) => {
    const layout = road([trap(1, 100, 400, targetKmh)], 0, 600)
    let s = at(layout, { meters, speed: startKmh / 3.6 })
    const sent: { at: number; up: boolean }[] = [{ at: -9, up: false }]
    let lost = 0
    let fastest = 0
    while (s.traps.results.length === 0) {
      const up = wallUp(s)
      if (up !== sent.at(-1)!.up) sent.push({ at: s.seconds, up })
      const felt = sent.filter((x) => s.seconds - x.at >= (x.up ? 1.7 : 2.3)).at(-1)!
      if (felt.up) lost += 0.1
      if (s.traps.brakingSince === null) fastest = s.speed * 3.6
      s = stepRoute(s, 0.1, s.traps.brakingSince === null ? pedal : coast)
    }
    return { changes: sent.length - 1, wheelKmh: fastest - lost * 3.6 }
  }

  it('goes up once and comes off in time to slow the wheel as much as the Dog', () => {
    for (const [from, to] of [
      [60, 28],
      [45, 20],
      [45, 28],
    ] as const) {
      const { changes, wheelKmh } = follow(from, to)
      expect(changes).toBe(2)
      expect(Math.abs(wheelKmh - to)).toBeLessThan(2)
    }
  })

  it('stays off when there is too little to slow for the trainer to follow', () => {
    expect(follow(29, 28, 365).changes).toBe(0)
  })
})

describe('the cue to stop pedaling', () => {
  const one = road([trap(1, 100, 300, 20)], 0, 600)

  it('counts down at the speed being ridden, and stopping when it runs out clears the trap', () => {
    let s = at(one, { meters: 120, speed: 12 })
    const seen: (number | string)[] = []
    let told = false
    while (!s.traps.results.length) {
      const cue = stopCue(s)
      const now = cue?.kind === 'soon' ? cue.seconds : (cue?.kind ?? 'none')
      if (now !== seen.at(-1)) seen.push(now)
      told ||= cue?.kind === 'now'
      s = stepRoute(s, 0.1, told ? coast : pedal)
    }
    expect(seen).toEqual(['none', 5, 4, 3, 2, 1, 'now', 'coasting'])
    expect(s.traps.results[0]).toMatchObject({ cleared: true })
  })

  it.each([0, 1])(
    'clears every trap of three laps of Sizzle for a rider who stops %s s after it',
    (late) => {
      let s = startRoute(routeById('route-sizzle')!, { ftp: 250, riderKg: 75 }, 3)
      let since: number | null = null
      while (!s.finished) {
        const cue = stopCue(s)
        since = cue && cue.kind !== 'soon' ? (since ?? s.seconds) : null
        s = stepRoute(s, 0.1, since !== null && s.seconds - since >= late ? coast : pedal)
      }
      expect(s.traps.results).toHaveLength(27)
      expect(s.traps.results.filter((r) => !r.cleared)).toEqual([])
    },
  )

  it('keeps a coasting rider off the pedals at the target, where pedaling again would bust the trap', () => {
    const slowed = { speed: 20 / 3.6, traps: { next: 0, brakingSince: 3, results: [] } }
    expect(stopCue(at(one, { meters: 280, ...slowed }))).toMatchObject({ kind: 'coasting' })
    expect(stopCue(at(one, { meters: 280, ...slowed, speed: 17 / 3.6 }))).toBeNull()
  })

  it('stays quiet while a rider pedals to hold the target, as long as that clears the trap', () => {
    const holding = {
      speed: 20.4 / 3.6,
      power: 100,
      traps: { next: 0, brakingSince: 3, results: [] },
    }
    expect(stopCue(at(one, { meters: 280, ...holding }))).toBeNull()
    expect(trapSigns(at(one, { meters: 280, ...holding }))).toEqual([{ index: 0, state: 'ready' }])
  })

  it('comes earlier for a faster rider, and never for one slow enough already', () => {
    expect(stopCue(at(one, { meters: 150, speed: 10 }))).toBeNull()
    expect(stopCue(at(one, { meters: 150, speed: 15 }))).toMatchObject({ kind: 'soon' })
    expect(stopCue(at(one, { meters: 290, speed: 5 }))).toBeNull()
  })
})

describe('the banners over the road', () => {
  const two = road([trap(1, 100, 200, 20), trap(2, 215, 260, 20)], 0, 600)

  it('are unlit far from a corner, then say slow down or good depending on the speed', () => {
    expect(trapSigns(at(two, { meters: 20, speed: 10 }))).toEqual([])
    expect(trapSigns(at(two, { meters: 180, speed: 10 }))).toEqual([{ index: 0, state: 'slow' }])
    expect(trapSigns(at(two, { meters: 180, speed: 5 }))).toEqual([{ index: 0, state: 'ready' }])
  })

  it('tell a rider past the braking point to stop', () => {
    const braking = { next: 0, brakingSince: 3, results: [] }
    expect(trapSigns(at(two, { meters: 180, speed: 10, traps: braking }))).toEqual([
      { index: 0, state: 'stop' },
    ])
  })

  it('shows the next close corner only after the Spill ends', () => {
    const s = ride(at(two, { meters: 195, speed: 12 }), pedal, undefined, 1)
    expect(trapSigns(s)).toEqual([{ index: 0, state: 'busted' }])
    const recovered = { ...s, traps: { ...s.traps, spill: null } }
    expect(trapSigns(recovered)).toEqual([
      { index: 0, state: 'busted' },
      { index: 1, state: 'slow' },
    ])
  })

  it('light the same banner again on the next lap', () => {
    const looped = { ...startRoute({ ...two, loop: true }, { ftp: 250, riderKg: 75 }, 2) }
    const s = ride(
      { ...looped, meters: 595, speed: 5, traps: { next: 2, brakingSince: null, results: [] } },
      pedal,
      undefined,
      2,
    )
    expect(trapSigns({ ...s, meters: 780 })).toEqual([{ index: 0, state: 'ready' }])
  })
})

describe('what the screen shows', () => {
  const layout = road([trap(1, 200, 270, 28), trap(2, 500, 560, 24)])
  const where = (meters: number, speed = 12, over: Partial<RouteState> = {}) =>
    at(layout, { meters, speed, ...over })

  it('warns from 5 s before the rider has to brake, and at least 50 m', () => {
    // 43 km/h needs 72 m to slow down: the brake at 198 m, the warning 60 m before it.
    expect(trapView(where(130, 12)).state).toBe('none')
    expect(trapView(where(145, 12))).toMatchObject({
      state: 'warn',
      targetKmh: 28,
      metersToCorner: 125,
    })
    expect(trapView(where(105, 20)).state).toBe('warn') // 72 km/h needs 220 m
    expect(trapView(where(215, 1)).state).toBe('none') // slow: still 50 m minimum
    expect(trapView(where(220, 1)).state).toBe('ready') // already under the target
  })

  it('near a trap from that warning until the corner ends', () => {
    expect(nearTrap(where(100, 12))).toBe(false)
    expect(nearTrap(where(165, 12))).toBe(true)
    expect(nearTrap(where(240, 12, { traps: { next: 0, brakingSince: 0, results: [] } }))).toBe(
      true,
    )
    expect(
      nearTrap(
        where(289, 12, {
          traps: {
            next: 1,
            brakingSince: null,
            results: [{ index: 0, cleared: true, speedKmh: 27, at: 5 }],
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
            results: [{ index: 0, cleared: true, speedKmh: 27, at: 5 }],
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
      results: [{ index: 0, cleared: false, spill: 'spinout' as const, speedKmh: 37, at: 10 }],
    }
    expect(trapView(where(271, 12, { traps: busted, seconds: 10 }))).toMatchObject({
      state: 'busted',
      spill: 'spinout',
      targetKmh: 28,
    })
    expect(trapView(where(285, 12, { traps: busted, seconds: 20 })).state).toBe('busted') // still in the corner
    expect(trapView(where(300, 12, { traps: busted, seconds: 12 })).state).toBe('busted') // out, but under 2.5 s
    expect(trapView(where(300, 12, { traps: busted, seconds: 13 })).state).toBe('none')

    const cleared = {
      ...busted,
      results: [{ index: 0, cleared: true, speedKmh: 27, at: 10 }],
    }
    expect(trapView(where(250, 12, { traps: cleared, seconds: 10.5 })).state).toBe('cleared')
  })
})

it('exposes the next warning while the previous clear is still displayed', () => {
  const layout = road([trap(1, 220, 300), trap(2, 240, 340, 25)])
  const cleared = judgeTraps(at(layout, { meters: 301, speed: 0 }))
  expect(trapView(cleared).state).toBe('cleared')
  expect(trapApproach(cleared)).toMatchObject({ state: 'ready', targetKmh: 25, metersToCorner: 39 })
})

describe('Speed Trap sounds', () => {
  it('announces at the warning boundary and judges close traps separately on each Lap', () => {
    const layout = road([trap(1, 220, 300), trap(2, 240, 320)], 0, 800)
    const start = at(layout, { laps: 2, meters: 249, speed: 0 })
    const cues = createTrapCueTracker()
    expect(cues(start)).toEqual([])
    expect(cues({ ...start, meters: 250 })).toEqual(['upcoming'])
    expect(cues(start)).toEqual([])
    expect(cues({ ...start, meters: 250 })).toEqual([])

    const first = judgeTraps({ ...start, meters: 300 })
    expect(cues(first)).toEqual(['cleared', 'upcoming'])
    const second = judgeTraps({ ...first, meters: 320, speed: 10 })
    expect(cues(second)).toEqual(['failed'])
    expect(cues(second)).toEqual([])

    expect(
      cues({ ...second, meters: 1050, speed: 0, traps: { ...second.traps, spill: null } }),
    ).toEqual(['upcoming'])
    expect(createTrapCueTracker()({ ...start, meters: 250 })).toEqual(['upcoming'])
  })

  it('reports every outcome when one step crosses multiple corners', () => {
    const layout = road([trap(1, 210, 300, 28), trap(2, 225, 302, 23)])
    const cues = createTrapCueTracker()
    const before = at(layout, { meters: 299, speed: 8 })
    expect(cues(before)).toEqual(['upcoming'])
    const after = judgeTraps({ ...before, meters: 302 })
    expect(cues(after)).toEqual(['cleared', 'failed'])
    expect(cues(after)).toEqual([])
  })
})
