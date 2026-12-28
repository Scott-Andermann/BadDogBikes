import { routes, type RouteLayout } from '../race/routes'
import { stopCue } from '../route/speedTraps'
import { freshRider, rideDemo } from './demoRider'
import { frontGrid } from './frontGrid.testutil'
import {
  createRouteRace,
  dogOf,
  placeOf,
  raceOver,
  settleRace,
  standings,
  stepRace,
  trapRider,
  type Racer,
  type RaceState,
} from './raceSim'
import { flatView, raceRoad } from './routeRace'
import { tactics, type MoveKind, type View } from './tactics'

const sizzle = routes.find((r) => r.id === 'route-sizzle')!
const rider = { ftp: 250, riderKg: 75 }

/** Rides the pads to the line, letting go at each cue if `heeds`. */
function race(layout: RouteLayout, seed: number, heeds: boolean): RaceState {
  let r = frontGrid(createRouteRace(layout, 1, rider, seed)),
    legs = freshRider()
  while (!raceOver(r) && r.t < 2000) {
    const cue = stopCue(trapRider(r, dogOf(r))!)
    const pedal = !(cue?.kind === 'repair' || (heeds && cue && cue.kind !== 'soon'))
    legs = rideDemo(legs, { pedal, push: false }, 1, 0.1)
    r = stepRace(r, 0.1, legs.effort)
  }
  return r
}

const alone = (layout: RouteLayout): RaceState => {
  const r = createRouteRace(layout, 1, rider, 1)
  return { ...r, racers: [dogOf(r)] }
}

describe('a Race on a Route', () => {
  it('makes a rider who speeds through corners lose the road itself, not just time on paper', () => {
    const timeOf = (heeds: boolean) => dogOf(race(sizzle, 7919, heeds)).finishedAt!
    expect(timeOf(false)).toBeGreaterThan(timeOf(true) + 10)
  })

  it('lets the pack ride past someone who is down, without a Draft or a queue', () => {
    const flat = { ...sizzle, traps: [], slopes: sizzle.slopes.map(() => 0) }
    const r = createRouteRace(flat, 1, rider, 1)
    const spill = { kind: 'flat' as const, trapIndex: 0, from: 0, to: 0, age: 5, repair: 15 }
    const [dog, rival] = r.racers as [Racer, Racer]
    const down = { ...dog, meters: 510, traps: { ...dog.traps, spill } }
    const coming = { ...rival, meters: 500, speed: 10 }
    let s: RaceState = { ...r, racers: [down, coming] }
    for (let i = 0; i < 30; i++) {
      s = stepRace(s, 0.1, 0)
      expect(s.racers[1]!.draft).toBe(0)
    }
    expect(s.racers[0]!.meters).toBe(510)
    expect(s.racers[1]!.meters).toBeGreaterThan(520)
  })

  it('has an NPC who takes a corner too fast spill, then fix the bike and finish', () => {
    const r = createRouteRace(sizzle, 1, rider, 1)
    const corner = sizzle.traps[0]!.cornerMeters
    const npc = { ...r.racers[1]!, meters: corner - 1, speed: 70 / 3.6 }
    let s: RaceState = { ...r, racers: [dogOf(r), npc] }
    s = stepRace(s, 0.1, 0)
    expect(['flat', 'chain']).toContain(s.racers[1]!.traps.spill?.kind)
    for (let i = 0; i < 190; i++) s = stepRace(s, 0.1, 0)
    expect(s.racers[1]!.traps.spill).toBeNull()
    expect(settleRace(s).racers[1]!.finishedAt).not.toBeNull()
  })

  it('pauses a repair for low-power pedaling on a trainer', () => {
    const r = createRouteRace(sizzle, 1, rider, 1, true)
    const dog = dogOf(r)
    const spill = { kind: 'chain' as const, trapIndex: 0, age: 5, from: 0, to: 0, repair: 10 }
    const repairing = { ...r, racers: [{ ...dog, traps: { ...dog.traps, spill } }] }
    const pedaling = stepRace(repairing, 0.1, 0.05, 60)
    expect(dogOf(pedaling).traps.spill?.repair).toBe(10)
    expect(stopCue(trapRider(pedaling, dogOf(pedaling))!)).toMatchObject({ pedaling: true })
    const stopped = stepRace(pedaling, 0.1, 0, 0)
    expect(dogOf(stopped).traps.spill?.repair).toBeCloseTo(9.9)
    expect(stopCue(trapRider(stopped, dogOf(stopped))!)).toMatchObject({ pedaling: false })
  })

  it('feels the hills: the same watts are slower up than down', () => {
    const speedOn = (slope: number) => {
      let r = alone({ ...sizzle, traps: [], slopes: sizzle.slopes.map(() => slope) })
      for (let i = 0; i < 600; i++) r = stepRace(r, 0.1, 0.9)
      return dogOf(r).speed
    }
    expect(speedOn(0.08)).toBeLessThan(speedOn(0) * 0.6)
    expect(speedOn(-0.04)).toBeGreaterThan(speedOn(0) * 1.2)
  })

  it("slows the Dog with the wheel on a trainer, where pedaling can't cancel the brake", () => {
    const through = (effort: number, trainer: boolean) => {
      let r = createRouteRace(sizzle, 1, rider, 1, trainer)
      r = { ...r, racers: [dogOf(r)] }
      while (!raceOver(r)) {
        const fixing = stopCue(trapRider(r, dogOf(r))!)?.kind === 'repair'
        r = stepRace(r, 0.1, fixing ? 0 : effort)
      }
      return dogOf(r)
    }
    const over = (x: Racer) =>
      x.traps.results.reduce(
        (sum, r) => sum + Math.max(0, r.speedKmh - sizzle.traps[r.index]!.targetKmh),
        0,
      )
    expect(over(through(0.8, true))).toBeLessThan(over(through(0.8, false)) / 3)
    expect(over(through(1.6, true))).toBeGreaterThan(over(through(0.8, true)))
  })

  it('has NPCs brake for corners and mostly clear them, without being perfect', () => {
    const results = [9, 10, 11, 12, 13, 14, 15, 16].flatMap((seed) =>
      settleRace(race(sizzle, seed * 7919, true))
        .racers.filter((x) => x.style)
        .flatMap((x) => {
          expect(x.traps.results).toHaveLength(sizzle.traps.length)
          return x.traps.results
        }),
    )
    const cleared = results.filter((x) => x.cleared).length / results.length
    expect(cleared).toBeGreaterThan(0.85)
    expect(cleared).toBeLessThan(1)
  })

  it('gives the win to the first across the line', () => {
    const done = settleRace(race(sizzle, 7919, true))
    const order = standings(done)
    const times = order.map((x) => x.finishedAt!)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(placeOf(done, 'dog')).toBe(1 + times.filter((t) => t < dogOf(done).finishedAt!).length)
  })
})

describe('an NPC coming out of a corner', () => {
  const trap = { id: 'a', brakeMeters: 100, cornerMeters: 150, exitMeters: 160, targetKmh: 20 }
  const flat = {
    ...sizzle,
    lengthMeters: 2000,
    traps: [trap],
    slopes: sizzle.slopes.map(() => 0),
  }

  /** One NPC, alone on the front, a meter past the exit. Returns the share of its own FTP it rides next. */
  function out(
    { speed = 4, kind = 'sit' as MoveKind, tired = false, again = false, entered = 99 },
    at = 165,
  ): number {
    const second = { id: 'b', brakeMeters: 170, cornerMeters: 180, exitMeters: 190, targetKmh: 10 }
    const r = createRouteRace(again ? { ...flat, traps: [trap, second] } : flat, 1, rider, 1)
    const [dog, npc] = r.racers as [Racer, Racer]
    const taken = { index: 0, cleared: true, speedKmh: 20, at: entered }
    const s = stepRace(
      {
        ...r,
        t: 100,
        racers: [
          { ...dog, meters: 0 },
          {
            ...npc,
            meters: at,
            speed,
            tired,
            legs: tired ? 0.1 : 1,
            nextThink: 1e9,
            move: { kind, from: 0, least: 1e9, until: 1e9, effort: 1.1 },
            traps: {
              ...npc.traps,
              next: 1,
              results: [taken],
              brakingSince: again ? 99.5 : null,
            },
          },
        ],
      },
      0.1,
      0,
    )
    return s.racers[1]!.effort / npc.profile!.ftp
  }

  it('pushes to get back up to speed, and stops once it is there', () => {
    expect(out({})).toBeCloseTo(tactics.cornerKick)
    expect(out({ speed: 14 })).toBeLessThan(1)
  })

  it('sprints out of it when attacking or chasing, and not from a surge or a breakaway', () => {
    for (const kind of ['attack', 'chase'] as const)
      expect(out({ kind })).toBeCloseTo(tactics.cornerSprint)
    for (const kind of ['surge', 'break'] as const)
      expect(out({ kind })).toBeCloseTo(tactics.cornerKick)
  })

  it('does not push past the tired cap, or into the brakes for the next corner', () => {
    expect(out({ tired: true })).toBeLessThanOrEqual(tactics.tiredCap + 1e-9)
    expect(out({ again: true })).toBeLessThan(1)
  })

  it('pushes only on the road just past the exit', () => {
    expect(out({}, 155)).toBeLessThan(1)
    expect(out({}, 160 + tactics.cornerRun + 1)).toBeLessThan(1)
  })

  it('still pushes out of a long corner that took a while to get through', () => {
    expect(out({ entered: 40 })).toBeCloseTo(tactics.cornerKick)
  })
})

describe('a line of riders braking for a slow corner', () => {
  // Sizzle's first corner is 12 km/h. Ten riders in one file used to concertina almost to a stop behind it (#122).
  it('keeps every NPC rolling, without the line riding into itself', () => {
    // Seconds that two riders in the line spent closer than a bike's length.
    let overlapped = 0
    for (const seed of [31676, 31677]) {
      let r = createRouteRace(sizzle, 3, { ftp: 270, riderKg: 75 }, seed, false, {}, 10)
      // The Dog is taken out of the way.
      r = { ...r, racers: r.racers.map((x, i) => (i ? x : { ...x, meters: -1e5 })) }
      const crawling = r.racers.map(() => 0)
      for (let i = 0; i < 1500; i++) {
        r = stepRace(r, 0.1, 0)
        r.racers.forEach((x, n) => {
          if (!n) return
          crawling[n] = x.speed < 1.5 ? crawling[n]! + 0.1 : 0
          expect(crawling[n]).toBeLessThan(5)
        })
        const line = r.racers.slice(1).filter((x) => !x.wide && !x.aside && !x.traps.spill)
        for (const [n, x] of line.entries())
          for (const o of line.slice(n + 1))
            if (Math.abs(x.meters - o.meters) < 1.7) overlapped += 0.1
      }
    }
    // What these two Races came to before the fix, rounded up. Without any holding back it is over 90.
    expect(overlapped).toBeLessThan(10)
  }, 60_000)

  // At the corner's own speed, and crawling under it.
  it.each([12 / 3.6, 1.5])('lets a rider who is too close drop back at %f m/s', (speed) => {
    const r = createRouteRace(sizzle, 1, rider, 1, false, {}, 10)
    const meters = sizzle.traps[0]!.cornerMeters - 20
    const [dog, rival, ...rest] = r.racers as [Racer, Racer, ...Racer[]]
    // Both are braking, so the rider behind has no call to swing out and pass.
    const braking = { ...dog.traps, brakingSince: 0 }
    let s: RaceState = {
      ...r,
      racers: [
        { ...dog, meters: meters + 1, speed, traps: braking },
        { ...rival, meters, speed, traps: braking },
        ...rest.map((x) => ({ ...x, meters: -1e5 })),
      ],
    }
    // Just enough watts to hold the wheel ahead at that speed.
    for (let i = 0; i < 20; i++) s = stepRace(s, 0.1, speed > 2 ? 0.1 : 0.03)
    expect(s.racers[0]!.meters - s.racers[1]!.meters).toBeGreaterThan(speed > 2 ? 2 : 1.5)
  })
})

describe('a line of riders behind a Dog that slows to a crawl', () => {
  it.each([0.03, 0.04])(
    'does not park a rider inside a Dog riding at %f of FTP',
    (creep) => {
      let r = createRouteRace(sizzle, 3, { ftp: 270, riderKg: 75 }, 31678, false, {}, 10)
      for (let i = 0; i < 2500; i++) {
        const { brakingSince, slowed } = dogOf(r).traps
        const effort = brakingSince !== null && !slowed ? 0 : r.t < 40 ? 1 : creep
        r = stepRace(r, 0.1, effort)
      }
      const dog = dogOf(r)
      const inside = r.racers.filter(
        (x) => x !== dog && !x.wide && Math.abs(x.meters - dog.meters) < 1.7,
      )
      expect(inside).toHaveLength(0)
    },
    60_000,
  )
})

describe('a field leaving the grid', () => {
  // Sizzle's first brake point is behind the line, so the corner is being braked for from the grid on.
  it('does not ride into each other on the way to the first corner', () => {
    let r = createRouteRace(sizzle, 1, { ftp: 270, riderKg: 75 }, 31686, false, {}, 10)
    for (let i = 0; i < 200; i++) {
      r = stepRace(r, 0.1, 0)
      const line = r.racers.slice(1).filter((x) => !x.wide && !x.aside && !x.traps.spill)
      for (const [n, x] of line.entries())
        for (const o of line.slice(n + 1))
          expect(Math.abs(x.meters - o.meters)).toBeGreaterThan(1.7)
    }
  }, 60_000)
})

it('reads the speed of an attacker being covered on the same scale as the wheel ahead', () => {
  const seen = { meters: 100, left: 900, raceMeters: 1000, speed: 5, speedAhead: 6 }
  const flat = flatView(raceRoad(sizzle, 1, rider), {
    ...(seen as View),
    target: { onWheel: false, speed: 6 },
  })
  expect(flat.target).toEqual({ onWheel: false, speed: flat.speedAhead })
})
