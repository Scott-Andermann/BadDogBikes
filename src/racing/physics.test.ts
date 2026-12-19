import { describe, expect, it } from 'vitest'
import { draftSaving, effortFor, speedAt } from './physics'

// Expected shares come from the road-cycling power equation for an 83 kg rider, worked out by hand in the design doc.
describe('race physics', () => {
  it('rides FTP alone at the track speed the rest of the app uses', () => {
    expect(speedAt(1)).toBeCloseTo(14, 5)
  })

  it('makes extra watts pay off less and less, because air drag grows with speed', () => {
    expect(speedAt(1.2) / speedAt(1)).toBeCloseTo(1.069, 2)
    expect(speedAt(1.5) / speedAt(1)).toBeCloseTo(1.158, 2)
  })

  it('needs about a quarter fewer watts on a wheel', () => {
    const onWheel = 1 - draftSaving(3.4, 1)
    expect(effortFor(speedAt(1), onWheel)).toBeCloseTo(0.74, 2)
    expect(effortFor(speedAt(1.5), onWheel)).toBeCloseTo(1.1, 2)
    expect(effortFor(speedAt(1), 1 - draftSaving(3.4, 2))).toBeCloseTo(0.67, 2)
  })

  it('fades the draft to nothing as the gap opens', () => {
    const near = draftSaving(3.4, 1), middle = draftSaving(8, 1)
    expect(near).toBeGreaterThan(middle)
    expect(middle).toBeGreaterThan(0)
    expect(draftSaving(14, 1)).toBe(0)
  })

  it('stops a rider who stops pedaling', () => {
    expect(speedAt(0)).toBe(0)
  })
})
