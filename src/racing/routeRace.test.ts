import { routes, type RouteLayout } from '../race/routes'
import { penaltySeconds, stopCue } from '../route/speedTraps'
import { freshRider, rideDemo } from './demoRider'
import {
  createRouteRace,
  dogOf,
  placeOf,
  raceOver,
  raceTime,
  settleRace,
  standings,
  stepRace,
  trapRider,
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
    const pedal = !(heeds && cue && cue.kind !== 'soon')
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
  it('never changes the speed of a rider who takes a corner too fast, only their time', () => {
    const run = (layout: RouteLayout) => {
      let r = alone(layout)
      while (!raceOver(r)) r = stepRace(r, 0.1, 0.9)
      return dogOf(r)
    }
    const trapped = run(sizzle),
      free = run({ ...sizzle, traps: [] })
    expect(trapped.finishedAt).toBe(free.finishedAt)
    expect(penaltySeconds(trapped)).toBeGreaterThan(20)
    expect(raceTime(trapped)).toBe(free.finishedAt! + penaltySeconds(trapped))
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
      while (!raceOver(r)) r = stepRace(r, 0.1, effort)
      return dogOf(r)
    }
    expect(penaltySeconds(through(0.8, true))).toBeLessThan(penaltySeconds(through(0.8, false)) / 3)
    expect(penaltySeconds(through(1.6, true))).toBeGreaterThan(penaltySeconds(through(0.8, true)))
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

  it('gives the win to the best time with penalties, not to the first across the line', () => {
    const atLine = race(sizzle, 7919, false)
    expect(atLine.racers.slice(1).every((x) => x.finishedAt === null)).toBe(true)
    const done = settleRace(atLine)
    expect(done.racers.every((x) => x.finishedAt !== null)).toBe(true)
    expect(placeOf(done, 'dog')).toBe(4)
    const times = standings(done).map((x) => raceTime(x)!)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })
})
