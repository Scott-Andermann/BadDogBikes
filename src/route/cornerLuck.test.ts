import type { RouteLayout } from '../race/routes'
import { createRouteRace, dogOf, trapRider, setBrakeOnEase } from '../racing/raceSim'
import { startRoute, stepRoute, type RouteState } from './routeSim'
import { holdChance } from './spill'
import { trapSigns, wallUp } from './speedTraps'

const layout: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  lengthMeters: 900,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: 90 }, () => 0),
  traps: [{ id: 'a', brakeMeters: 200, cornerMeters: 300, exitMeters: 320, targetKmh: 22 }],
}
const rider = { ftp: 250, riderKg: 75 }

/** Enters the corner this much over its target. */
const enter = (over: number, seed?: number, dt = 0.1): RouteState => {
  const s = { ...startRoute(layout, rider, 1, { seed }), meters: 299.9, speed: (22 + over) / 3.6 }
  return stepRoute(s, dt, { power: 150, cadence: 85 })
}

describe('luck in a corner taken too fast', () => {
  it('gets worse the faster the rider goes, and runs out', () => {
    expect(holdChance(1)).toBe(1)
    const chances = [2, 5, 9, 13].map(holdChance)
    expect(chances).toEqual([...chances].sort((a, b) => b - a))
    expect(chances[0]).toBeGreaterThan(0.7)
    expect(chances[3]).toBeGreaterThan(0)
    expect(holdChance(16)).toBe(0)
  })

  it('comes out about as often as the odds say, and keeps the speed of a rider who made it', () => {
    const passes = Array.from({ length: 2000 }, (_, seed) => enter(5, seed))
    const made = passes.filter((s) => s.traps.results[0]!.cleared)
    expect(made.length / passes.length).toBeCloseTo(holdChance(5), 1)
    expect(made[0]!.traps).toMatchObject({
      spill: undefined,
      results: [{ lucky: true, spill: null }],
    })
    expect(made[0]!.speed * 3.6).toBeGreaterThan(26)
    expect(passes.find((s) => !s.traps.results[0]!.cleared)!.traps.spill!.kind).toBe('fishtail')
  })

  it('never fails a rider within the limit or saves one far over it', () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(enter(0.5, seed).traps.results[0]).toMatchObject({ cleared: true })
      expect(enter(0.5, seed).traps.results[0]!.lucky).toBeUndefined()
      expect(enter(20, seed).traps.results[0]).toMatchObject({ cleared: false })
    }
  })

  it('is drawn anew for each corner and lap', () => {
    const looped = { ...layout, loop: true }
    const outcomes = Array.from({ length: 40 }, (_, lap) => {
      const start = startRoute(looped, rider, 1, { seed: 7 })
      const s = {
        ...start,
        laps: 40,
        meters: lap * 900 + 299.9,
        speed: 28 / 3.6,
        traps: { ...start.traps, next: lap },
      }
      return stepRoute(s, 0.1, { power: 150, cadence: 85 }).traps.results[0]!.cleared
    })
    expect(new Set(outcomes).size).toBe(2)
  })

  it('differs between the riders of one Race', () => {
    const seeds = createRouteRace(layout, 1, rider, 5).racers.map((x) => x.traps.seed)
    expect(new Set(seeds).size).toBe(4)
  })
})

describe('a trainer brake that waits for the rider to ease off', () => {
  /** Rides at 35 km/h to the braking point, then on at `effort`, easing to `after` at `easeAt` meters. */
  const go = (easeOff: boolean, effort: number, easeAt = Infinity, after = 0) => {
    let s = { ...startRoute(layout, rider, 1, { easeOff }), meters: 200, speed: 35 / 3.6 }
    const walls: number[] = []
    while (s.traps.results.length === 0) {
      if (s.traps.brakingSince === null) s = { ...s, speed: 35 / 3.6 }
      if (wallUp(s)) walls.push(s.meters)
      const share = s.meters >= easeAt ? after : effort
      s = stepRoute(s, 0.1, { power: share * rider.ftp, cadence: share ? 85 : 0 })
    }
    return { over: s.traps.results[0]!.speedKmh - 22, walls }
  }

  it('leaves a rider who keeps pedaling at speed, where the automatic brake slows them', () => {
    expect(go(false, 0.8).over).toBeLessThan(1)
    expect(go(false, 0.8).walls.length).toBeGreaterThan(0)
    expect(go(true, 0.8).over).toBeGreaterThan(9)
    expect(go(true, 0.8).walls).toEqual([])
  })

  it('brakes for lower watts, without a full stop', () => {
    expect(go(true, 0.8, 236, 0.3).over).toBeLessThan(1)
  })

  it('makes braking later mean arriving faster', () => {
    const [early, late, later] = [236, 262, 280].map((m) => go(true, 0.8, m).over)
    expect(early).toBeLessThan(1)
    expect(late).toBeGreaterThan(early!)
    expect(later).toBeGreaterThan(late!)
  })

  it('still sends the slope to a trainer whose rider eases off', () => {
    const { walls } = go(true, 0.8, 236)
    expect(walls[0]).toBeGreaterThanOrEqual(236)
  })

  it('lets go for a rider who changes their mind and pushes', () => {
    let s = { ...startRoute(layout, rider, 1, { easeOff: true }), meters: 215, speed: 50 / 3.6 }
    const on = (share: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 0.1)
        s = stepRoute(s, 0.1, { power: share * 250, cadence: 80 })
    }
    on(0, 0.5)
    expect(wallUp(s)).toBe(true)
    // The slope itself raises the watts of legs that keep turning, so a little more is not a change of mind.
    on(0.7, 0.3)
    expect(wallUp(s)).toBe(true)
    on(1.2, 0.3)
    expect(wallUp(s)).toBe(false)
  })

  it('brakes on its own during Autopilot in a Race, which holds the watts for the rider', () => {
    const race = createRouteRace(layout, 1, rider, 5, true, {}, undefined, true)
    expect(trapRider(race, dogOf(race))!.easeOff).toBe(true)
    const resting = { ...race, active: [{ id: 'autopilot' as const, until: 9 }] }
    expect(trapRider(resting, dogOf(resting))!.easeOff).toBe(false)
  })

  it('takes up the brake setting as it is changed during a Race', () => {
    const race = createRouteRace(layout, 1, rider, 5, true, {}, undefined, false)
    const waiting = setBrakeOnEase(race, true)
    expect(trapRider(waiting, dogOf(waiting))!.easeOff).toBe(true)
    const byItself = setBrakeOnEase(waiting, false)
    expect(trapRider(byItself, dogOf(byItself))!.easeOff).toBe(false)
  })
})

describe('the braking point the road shows', () => {
  const brake = (over: Partial<RouteState>) =>
    trapSigns({ ...startRoute(layout, rider), power: 190, ...over })[0]?.brake

  it('is farther from the corner the faster the rider goes', () => {
    const slower = brake({ meters: 235, speed: 28 / 3.6 })!
    const faster = brake({ meters: 235, speed: 38 / 3.6 })!
    expect(slower).toBeGreaterThan(20)
    expect(faster).toBeGreaterThan(slower + 20)
  })

  it('is nowhere for a rider already slow enough', () => {
    expect(brake({ meters: 280, speed: 20 / 3.6 })).toBe(0)
  })

  it('covers all the road left once the rider is past it and still too fast', () => {
    const traps = { next: 0, brakingSince: 1, results: [] }
    expect(brake({ meters: 230, speed: 25 / 3.6, traps })).toBeGreaterThanOrEqual(70)
  })
})
