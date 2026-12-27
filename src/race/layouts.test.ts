import unityBlueHour from '../../unity/BadDogRace/Assets/Resources/Tracks/blue-hour/racing-line.json'
import unityFurnace from '../../unity/BadDogRace/Assets/Resources/Tracks/furnace/racing-line.json'
import unityViolet from '../../unity/BadDogRace/Assets/Resources/Tracks/violet-heights/racing-line.json'
import { sim } from '../game/challengeSim'
import { layouts } from './layouts'
import { routes, type RouteLayout } from './routes'
import { track } from './trackProgress'

describe.each([
  ['furnace', layouts.furnace, unityFurnace],
  ['blue-hour', layouts['blue-hour'], unityBlueHour],
  ['violet-heights', layouts['violet-heights'], unityViolet],
])('%s track', (_, layout, unityLine) => {
  // The app pins its own track revision and Unity pins another (ArtSync). If they differ, the Dog turns
  // onto a Shortcut where there is none.
  it('is the same track revision Unity draws', () => {
    expect(layout.lapMeters).toBeCloseTo(unityLine.lengthMeters, 1)
    expect(unityLine.shortcuts).toMatchObject(
      layout.shortcuts.map(({ id, entryMeters, exitMeters, lengthMeters }) => ({
        id,
        entryMeters,
        exitMeters,
        lengthMeters,
      })),
    )
  })

  it('has the same hills Unity draws', () => {
    layout.shortcuts.forEach(({ slopes, lengthMeters }, i) => {
      const heights = unityLine.shortcuts[i]!.points.map((p) => p[2]!)
      let height = 0
      let peak = 0
      for (const slope of slopes) {
        height += (slope * lengthMeters) / slopes.length
        peak = Math.max(peak, height)
      }
      expect(Math.abs(peak - Math.max(...heights))).toBeLessThan(0.5)
      expect(height).toBeCloseTo(0, 1) // back on the road, so a hill gives back the time it takes
    })
  })

  it('has no hill steeper than the trainer simulates', () => {
    for (const { points } of unityLine.shortcuts) {
      const steepest = Math.max(
        ...points
          .slice(1)
          .map(
            (p, i) =>
              Math.abs(p[2]! - points[i]![2]!) /
              Math.hypot(p[0]! - points[i]![0]!, p[1]! - points[i]![1]!),
          ),
      )
      expect(steepest).toBeLessThanOrEqual(sim.maxSlope)
    }
  })

  it('takes 4 to 5 laps to fill a 45 minute Ride', () => {
    const laps = (45 * 60 * track.metersPerSecond) / layout.lapMeters
    expect(laps).toBeGreaterThanOrEqual(4)
    expect(laps).toBeLessThanOrEqual(5)
  })
})

/** What is wrong with a route's data, if anything. The app and the physics trust it as written. */
function routeProblems(r: RouteLayout): string[] {
  const out: string[] = []
  if (!(r.lengthMeters > 0 && r.lengthMeters <= 20_000)) out.push('length')
  if (r.slopes.length !== Math.ceil(r.lengthMeters / r.stepMeters)) out.push('slope count')
  let climb = 0
  r.slopes.forEach((slope, i) => {
    climb += Math.max(0, slope) * Math.min(r.stepMeters, r.lengthMeters - i * r.stepMeters)
  })
  if (Math.abs(climb - r.climbMeters) > 0.05 * Math.max(r.climbMeters, 1)) out.push('climb')
  // On a loop, the first zone may reach back to the last corner, and that corner may end past the line.
  const last = r.traps.at(-1)?.exitMeters ?? 0
  let edge = r.loop ? last - r.lengthMeters : 0
  for (const trap of r.traps) {
    if (!(
      trap.brakeMeters >= edge &&
      trap.brakeMeters <= trap.cornerMeters &&
      trap.cornerMeters <= trap.exitMeters &&
      trap.targetKmh > 0
    ))
      out.push(`trap ${trap.id}`)
    edge = trap.exitMeters
  }
  if (!r.loop && edge > r.lengthMeters) out.push('trap past the end')
  return out
}

/** Routes that break the trainer limits on purpose, such as a real ride the user approved after the importer's warning. */
const steepOnPurpose = new Set<string>()

/**
 * Hills a trainer can't hold: over 15%, over 8% for more than 150 m, or over 8% on average for 300 m.
 * `trainer_problems` in assets/source/route-kit/route_geometry.py warns about the same limits before a build.
 */
function trainerProblems(r: RouteLayout): string[] {
  const grades = r.slopes.map((slope) => slope / Math.sqrt(1 - slope ** 2)) // slopes are along the road, grades along the ground
  const road = r.loop ? [...grades, ...grades] : grades // a climb may run over the line
  const out: string[] = []
  if (grades.some((grade) => Math.abs(grade) > 0.15)) out.push('steepest')
  let stretch = 0
  if (road.some((grade) => (stretch = grade > 0.08 ? stretch + r.stepMeters : 0) > 150))
    out.push('stretch')
  const steps = Math.min(300 / r.stepMeters, grades.length)
  if (
    road.some(
      (_, i) =>
        i + steps <= road.length && road.slice(i, i + steps).reduce((a, b) => a + b) / steps > 0.08,
    )
  )
    out.push('climb')
  return out
}

describe('imported routes', () => {
  it.each(routes.filter((r) => !steepOnPurpose.has(r.id)).map((r) => [r.id, r] as const))(
    '%s has hills a trainer can hold',
    (_, route) => {
      expect(trainerProblems(route)).toEqual([])
    },
  )

  it('spots hills that are too steep, or steep for too long', () => {
    const problems = (slopes: number[], loop = false) =>
      trainerProblems({
        id: 'r',
        name: 'R',
        loop,
        lengthMeters: slopes.length * 10,
        climbMeters: 0,
        stepMeters: 10,
        slopes,
        traps: [],
      })
    const hill = (meters: number, slope: number) => Array<number>(meters / 10).fill(slope)
    const flat = hill(400, 0)
    expect(problems([...flat, ...hill(130, 0.14), ...flat])).toEqual([])
    expect(problems([...flat, ...hill(30, 0.18), ...flat])).toEqual(['steepest'])
    expect(problems([...flat, ...hill(200, 0.09), ...flat])).toEqual(['stretch'])
    expect(
      problems([...flat, ...hill(140, 0.12), ...hill(20, 0.07), ...hill(140, 0.12), ...flat]),
    ).toEqual(['climb'])
    const overTheLine = [...hill(100, 0.09), ...flat, ...hill(100, 0.09)]
    expect(problems(overTheLine)).toEqual([])
    expect(problems(overTheLine, true)).toEqual(['stretch'])
  })

  it.each(routes.map((r) => [r.id, r] as const))(
    '%s has data the Route Ride can trust',
    (_, route) => {
      expect(routeProblems(route)).toEqual([])
    },
  )

  it('spots a route whose slopes, climb or traps disagree with its length', () => {
    const good: RouteLayout = {
      id: 'r',
      name: 'R',
      lengthMeters: 100,
      climbMeters: 5,
      stepMeters: 10,
      slopes: Array.from({ length: 10 }, (_, i) => (i < 5 ? 0.1 : 0)),
      traps: [
        { id: 'trap-1', brakeMeters: 10, cornerMeters: 30, exitMeters: 40, targetKmh: 28 },
        { id: 'trap-2', brakeMeters: 40, cornerMeters: 60, exitMeters: 70, targetKmh: 20 },
      ],
    }
    expect(routeProblems(good)).toEqual([])
    expect(routeProblems({ ...good, slopes: good.slopes.slice(1) })).toContain('slope count')
    expect(routeProblems({ ...good, climbMeters: 9 })).toContain('climb')
    expect(routeProblems({ ...good, traps: [good.traps[1]!, good.traps[0]!] })).toContain(
      'trap trap-1',
    )
    const early = { ...good, traps: [{ ...good.traps[0]!, brakeMeters: -20 }, good.traps[1]!] }
    expect(routeProblems(early)).toContain('trap trap-1')
    expect(routeProblems({ ...early, loop: true })).toEqual([])
    expect(
      routeProblems({
        ...early,
        loop: true,
        traps: [{ ...good.traps[0]!, brakeMeters: -40 }, good.traps[1]!],
      }),
    ).toContain('trap trap-1')
    expect(
      routeProblems({
        ...good,
        lengthMeters: 20_001,
        slopes: Array.from({ length: 2001 }, () => 0),
        climbMeters: 0,
      }),
    ).toContain('length')
  })
})
