import { describe, expect, it } from 'vitest'
import unityBlueHour from '../../unity/BadDogRace/Assets/Resources/Tracks/blue-hour/racing-line.json'
import unityFurnace from '../../unity/BadDogRace/Assets/Resources/Tracks/furnace/racing-line.json'
import { layouts } from './layouts'
import { track } from './trackProgress'

describe.each([
  ['furnace', layouts.furnace, unityFurnace],
  ['blue-hour', layouts['blue-hour'], unityBlueHour],
])('%s track', (_, layout, unityLine) => {
  // The app pins its own track revision and Unity pins another (ArtSync). If they differ, the Dog turns
  // onto a Shortcut where there is none.
  it('is the same track revision Unity draws', () => {
    expect(layout.lapMeters).toBeCloseTo(unityLine.lengthMeters, 1)
    expect(unityLine.shortcuts).toMatchObject(layout.shortcuts)
  })

  it('takes 4 to 5 laps to fill a 45 minute Ride', () => {
    const laps = (45 * 60 * track.metersPerSecond) / layout.lapMeters
    expect(laps).toBeGreaterThanOrEqual(4)
    expect(laps).toBeLessThanOrEqual(5)
  })
})
