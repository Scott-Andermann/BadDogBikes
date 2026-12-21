import { routes, type RouteLayout } from '../race/routes'
import { stopCue } from '../route/speedTraps'
import { freshRider, rideDemo } from './demoRider'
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

const sizzle = routes.find((r) => r.id === 'route-sizzle')!
const rider = { ftp: 250, riderKg: 75 }

/** Rides the pads to the line, letting go at each cue if `heeds`. */
function race(layout: RouteLayout, seed: number, heeds: boolean): RaceState {
  let r = createRouteRace(layout, 1, rider, seed),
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
    const results = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) =>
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
