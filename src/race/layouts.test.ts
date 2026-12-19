import unityBlueHour from '../../unity/BadDogRace/Assets/Resources/Tracks/blue-hour/racing-line.json'
import unityFurnace from '../../unity/BadDogRace/Assets/Resources/Tracks/furnace/racing-line.json'
import unityViolet from '../../unity/BadDogRace/Assets/Resources/Tracks/violet-heights/racing-line.json'
import { sim } from '../game/challengeSim'
import { layouts } from './layouts'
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
    expect(unityLine.shortcuts).toMatchObject(layout.shortcuts.map(({ id, entryMeters, exitMeters, lengthMeters }) => ({ id, entryMeters, exitMeters, lengthMeters })))
  })

  it('has the same hills Unity draws', () => {
    layout.shortcuts.forEach(({ slopes, lengthMeters }, i) => {
      const heights = unityLine.shortcuts[i]!.points.map((p) => p[2]!)
      let height = 0
      let peak = 0
      for (const slope of slopes) { height += (slope * lengthMeters) / slopes.length; peak = Math.max(peak, height) }
      expect(Math.abs(peak - Math.max(...heights))).toBeLessThan(0.5)
      expect(height).toBeCloseTo(0, 1) // back on the road, so a hill gives back the time it takes
    })
  })

  it('has no hill steeper than the trainer simulates', () => {
    for (const { points } of unityLine.shortcuts) {
      const steepest = Math.max(...points.slice(1).map((p, i) => Math.abs(p[2]! - points[i]![2]!) / Math.hypot(p[0]! - points[i]![0]!, p[1]! - points[i]![1]!)))
      expect(steepest).toBeLessThanOrEqual(sim.maxSlope)
    }
  })

  it('takes 4 to 5 laps to fill a 45 minute Ride', () => {
    const laps = (45 * 60 * track.metersPerSecond) / layout.lapMeters
    expect(laps).toBeGreaterThanOrEqual(4)
    expect(laps).toBeLessThanOrEqual(5)
  })
})
