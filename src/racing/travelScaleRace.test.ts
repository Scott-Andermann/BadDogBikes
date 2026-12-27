import type { RouteLayout } from '../race/routes'
import { stopCue } from '../route/speedTraps'
import { freshRider, rideDemo } from './demoRider'
import { drafting } from './physics'
import { sharesFile } from './raceFiles'
import { createRouteRace, dogOf, raceOver, settleRace, stepRace, trapRider } from './raceSim'

const road = (scale: number): RouteLayout => ({
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: 800 * scale,
  widthMeters: 12,
  climbMeters: 0,
  stepMeters: 10 * scale,
  slopes: Array.from({ length: 80 }, () => 0),
  traps: [
    {
      id: 'trap-1',
      brakeMeters: 300 * scale,
      cornerMeters: 400 * scale,
      exitMeters: 430 * scale,
      targetKmh: 22,
    },
  ],
  ...(scale !== 1 && { travelScale: scale }),
})

function race(scale: number, seed: number) {
  let r = createRouteRace(road(scale), 3, { ftp: 250, riderKg: 75 }, seed)
  let legs = freshRider()
  let overlaps = 0
  while (!raceOver(r) && r.t < 1000) {
    const cue = stopCue(trapRider(r, dogOf(r))!)
    legs = rideDemo(legs, { pedal: !(cue && cue.kind !== 'soon'), push: false }, 1, 0.1)
    r = stepRace(r, 0.1, legs.effort)
    // Once the grid has sorted itself out, two riders in one file never ride through each other.
    if (r.t > 15)
      for (const [i, a] of r.racers.entries())
        for (const b of r.racers.slice(i + 1))
          if (
            !a.traps.spill &&
            !b.traps.spill &&
            !a.aside &&
            !b.aside &&
            sharesFile(a, b) &&
            Math.abs(a.meters - b.meters) < drafting.wheel / 2
          )
            overlaps++
  }
  return { r: settleRace(r), overlaps }
}

describe('a Race on a Route with a travelScale', () => {
  it.each([1, 7919, 42])(
    'gets everyone round twice the road in about the same time without riding through each other (seed %i)',
    (seed) => {
      const plain = race(1, seed)
      const doubled = race(2, seed)
      for (const [i, x] of doubled.r.racers.entries()) {
        const before = plain.r.racers[i]!.finishedAt!
        expect(x.finishedAt).not.toBeNull()
        // Racing differs, since gaps don't grow with the road, but not by much.
        expect(x.finishedAt! / before).toBeGreaterThan(0.85)
        expect(x.finishedAt! / before).toBeLessThan(1.15)
      }
      expect(doubled.overlaps).toBeLessThanOrEqual(plain.overlaps + 5)
    },
  )
})
