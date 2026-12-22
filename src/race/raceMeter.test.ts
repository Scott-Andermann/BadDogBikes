import { createRaceMeter } from './raceMeter'

const smooth = { frames: 60, seconds: 1, late: 0, slow: 0, worstMs: 17 }

describe('race meter', () => {
  it('averages over all the time measured, not over the windows', () => {
    const meter = createRaceMeter()
    meter.unity(smooth)
    meter.unity({ frames: 60, seconds: 3, late: 60, slow: 2, worstMs: 80 })
    expect(meter.summary()).toMatchObject({ seconds: 4, fps: 30, late: 60, slow: 2, worstMs: 80 })
  })

  it('passes only at 58 fps or more with no slow frame, and not before a frame is measured', () => {
    const passes = (window: Partial<typeof smooth>) => {
      const meter = createRaceMeter()
      meter.unity({ ...smooth, ...window })
      return meter.summary().passes
    }
    expect(passes({ frames: 58 })).toBe(true)
    expect(passes({ frames: 57 })).toBe(false)
    expect(passes({ slow: 1 })).toBe(false)
    expect(createRaceMeter().summary().passes).toBe(false)
  })

  it('keeps the sim and bridge costs apart', () => {
    const meter = createRaceMeter()
    meter.sim(1)
    meter.sim(3)
    meter.bridge(0.5, 900)
    meter.bridge(0.1, 1100)
    const { simMs, simWorstMs, bridgeMs, bridgeWorstMs, bytes } = meter.summary()
    expect([simMs, simWorstMs, bridgeMs, bridgeWorstMs, bytes]).toEqual([2, 3, 0.3, 0.5, 1000])
  })
})
