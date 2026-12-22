import type { RouteLayout, SpeedTrap } from '../race/routes'
import { routeById } from '../race/routes'
import { startRoute, stepRoute, type RouteState } from './routeSim'
import { createTrapCues, type TrapCue } from './trapCues'

const trap = (n: number, cornerMeters: number, targetKmh: number): SpeedTrap => ({
  id: `trap-${n}`,
  brakeMeters: cornerMeters - 60,
  cornerMeters,
  exitMeters: cornerMeters + 15,
  targetKmh,
})

const loop = (traps: SpeedTrap[], lengthMeters = 600): RouteLayout => ({
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: lengthMeters / 10 }, () => 0),
  traps,
})

const start = (layout: RouteLayout, laps: number, over: Partial<RouteState> = {}): RouteState => ({
  ...startRoute(layout, { ftp: 250, riderKg: 75 }, laps),
  ...over,
})

/** Rides to the finish and gives each cue with the trap it was about, counted over the laps. */
function heard(s: RouteState, pedaling: (s: RouteState) => boolean, dt = 0.1) {
  const cues = createTrapCues()
  const all: { cue: TrapCue; next: number; meters: number }[] = []
  const listen = () =>
    cues(s).forEach((cue) => all.push({ cue, next: s.traps.next, meters: s.meters }))
  listen()
  for (let t = 0; t < 900 && !s.finished; t += dt) {
    s = stepRoute(s, dt, { pedaling: pedaling(s), push: false })
    listen()
    listen() // drawing the same moment twice says nothing new
  }
  expect(s.finished).toBe(true)
  return { all, results: s.traps.results }
}

describe('Speed Trap cues', () => {
  it('gives each trap one warning and one result on every lap, and starts over with a new Ride', () => {
    const layout = loop([trap(1, 250, 20), trap(2, 314, 45)])
    const careful = (s: RouteState) => s.traps.brakingSince === null
    const { all, results } = heard(start(layout, 2, { speed: 8 }), careful)
    expect(results.map((r) => r.cleared)).toEqual([true, true, true, true])
    // The second trap is slow enough already, so its warning is the soft one.
    const lap = ['upcoming', 'cleared', 'upcomingEasy', 'cleared']
    expect(all.map((x) => x.cue)).toEqual([...lap, ...lap])
    expect(heard(start(layout, 1, { speed: 8 }), careful).all.map((x) => x.cue)).toEqual(lap)
  })

  it('says a trap was failed, and holds the next warning until the rider is up again', () => {
    const layout = loop([trap(1, 250, 15), trap(2, 300, 15)])
    const cues = createTrapCues()
    let s = start(layout, 1, { meters: 150, speed: 9 })
    const all: TrapCue[] = []
    let duringSpill: TrapCue[] = []
    for (let i = 0; i < 600 && (s.traps.results.length < 1 || s.traps.spill); i++) {
      s = stepRoute(s, 0.1, { pedaling: !s.traps.spill, push: !s.traps.spill })
      const now = cues(s)
      all.push(...now)
      if (s.traps.spill) duringSpill = [...duringSpill, ...now]
    }
    expect(duringSpill).toEqual(['failed'])
    expect(all).toEqual(['upcoming', 'failed', 'upcomingEasy'])
  })

  it('warns during a slide when the next trap needs braking', () => {
    const layout = loop([trap(1, 250, 30), trap(2, 300, 10)])
    const cues = createTrapCues()
    let s = start(layout, 1, { meters: 235, speed: 9.5 })
    let duringSpill: TrapCue[] = []
    for (let i = 0; i < 100 && (s.traps.results.length < 1 || s.traps.spill); i++) {
      s = stepRoute(s, 0.1, { pedaling: true, push: false })
      const now = cues(s)
      if (s.traps.spill) duringSpill = [...duringSpill, ...now]
    }
    expect(duringSpill).toEqual(['failed', 'upcoming'])
  })

  it('reports both results when one long step crosses two corners', () => {
    const layout = loop([trap(1, 250, 40), trap(2, 256, 15)])
    const cues = createTrapCues()
    const before = start(layout, 1, { meters: 248, speed: 9 })
    expect(cues(before)).toEqual(['upcomingEasy'])
    const after = stepRoute(before, 1.5, { pedaling: true, push: false })
    expect(after.traps.results).toHaveLength(2)
    expect(cues(after)).toEqual(['cleared', 'failed'])
  })

  it('covers all 18 traps of two laps of Sizzle, back to back ones included', () => {
    const { all, results } = heard(
      start(routeById('route-sizzle')!, 2),
      (s) => s.traps.brakingSince === null,
    )
    expect(results).toHaveLength(18)
    expect(all.filter((x) => x.cue.startsWith('upcoming')).map((x) => x.next)).toEqual(
      Array.from({ length: 18 }, (_, i) => i),
    )
    expect(all.filter((x) => !x.cue.startsWith('upcoming'))).toHaveLength(18)
  })
})
