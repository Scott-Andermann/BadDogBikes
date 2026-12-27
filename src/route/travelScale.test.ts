// A Route with a travelScale is ridden as the same road at 1/scale the length would be: only the meters along it grow.
import type { RouteLayout } from '../race/routes'
import { startRoute, stepRoute, type RouteState } from './routeSim'
import { approach, stopCue, wallUp } from './speedTraps'

const road = (scale: number): RouteLayout => ({
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: 700 * scale,
  climbMeters: 0,
  stepMeters: 10 * scale,
  slopes: Array.from({ length: 70 }, () => 0),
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

/** What the rider is told and records on each step, over two laps of pedaling until told to stop. */
function ride(scale: number, trainer: boolean) {
  let s: RouteState = startRoute(road(scale), { ftp: 250, riderKg: 75 }, 2)
  const steps = []
  for (let i = 0; i < 3000 && !s.finished; i++) {
    const cue = stopCue(s)
    const coast = cue !== null && cue.kind !== 'soon'
    s = stepRoute(
      s,
      0.1,
      trainer
        ? { power: coast ? 0 : 220, cadence: coast ? 0 : 90 }
        : { pedaling: !coast, push: false },
    )
    steps.push({
      speed: s.speed,
      meters: s.meters / scale,
      cue: stopCue(s),
      approach: approach(s),
      wall: wallUp(s),
    })
  }
  return { steps, results: s.traps.results, seconds: s.seconds, finished: s.finished }
}

describe.each([false, true])('a Route with a travelScale (trainer: %s)', (trainer) => {
  const plain = ride(1, trainer)
  const doubled = ride(2, trainer)

  it('covers twice the road at the same speed, so a lap takes half the riding', () => {
    expect(plain.finished).toBe(true)
    expect(doubled.seconds).toBeCloseTo(plain.seconds, 6)
    for (const [i, step] of doubled.steps.entries()) {
      expect(step.speed).toBeCloseTo(plain.steps[i]!.speed, 6)
      expect(step.meters).toBeCloseTo(plain.steps[i]!.meters, 6)
    }
  })

  it('warns, brakes and judges each corner the same number of seconds ahead', () => {
    expect(doubled.results).toHaveLength(2)
    expect(doubled.results).toEqual(plain.results)
    expect(doubled.steps.map((x) => [x.cue, x.approach, x.wall])).toEqual(
      plain.steps.map((x) => [x.cue, x.approach, x.wall]),
    )
  })
})
