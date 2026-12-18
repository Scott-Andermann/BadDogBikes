import { describe, expect, it } from 'vitest'
import unityLine from '../../unity/BadDogRace/Assets/Resources/Track/racing-line.json'
import { furnaceLayout } from './furnaceLayout'
import { track } from './trackProgress'

describe('Furnace layout', () => {
  // The app pins its own track revision and Unity pins another (ArtSync). If they differ, the Dog turns
  // onto a Shortcut where there is none.
  it('is the same track revision Unity draws', () => {
    expect(furnaceLayout.lapMeters).toBeCloseTo(unityLine.lengthMeters, 1)
    expect(unityLine.shortcuts).toMatchObject(furnaceLayout.shortcuts)
  })

  it('takes 4 to 5 laps to fill a 45 minute Ride', () => {
    const laps = (45 * 60 * track.metersPerSecond) / furnaceLayout.lapMeters
    expect(laps).toBeGreaterThanOrEqual(4)
    expect(laps).toBeLessThanOrEqual(5)
  })
})
