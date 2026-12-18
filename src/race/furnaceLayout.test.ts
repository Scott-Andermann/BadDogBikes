import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { furnaceLayout } from './furnaceLayout'

// Unity places riders from this file; the Ride screen times Shortcuts from furnaceLayout. If they drift,
// the Dog turns onto a Shortcut where there is none.
const line = JSON.parse(readFileSync(new URL('../../assets/runtime/track-furnace/v3/racing-line.json', import.meta.url), 'utf8'))

describe('Furnace layout', () => {
  it('matches the racing line Unity uses', () => {
    expect(furnaceLayout.lapMeters).toBeCloseTo(line.lengthMeters, 1)
    expect(furnaceLayout.shortcuts.map((s) => s.id)).toEqual(line.shortcuts.map((s: { id: string }) => s.id))
    furnaceLayout.shortcuts.forEach((s, i) => {
      expect(s.entryMeters).toBeCloseTo(line.shortcuts[i].entryMeters, 1)
      expect(s.exitMeters).toBeCloseTo(line.shortcuts[i].exitMeters, 1)
      expect(s.lengthMeters).toBeCloseTo(line.shortcuts[i].lengthMeters, 1)
    })
  })
})
