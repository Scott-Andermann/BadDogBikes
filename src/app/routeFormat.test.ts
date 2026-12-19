import { describe, expect, it } from 'vitest'
import type { RouteLayout } from '../race/routes'
import { bestLine, formatDiff, formatTime, routeProfile, trapBanner } from './routeFormat'

describe('route text', () => {
  it('carries a rounded-up minute and an hour over instead of showing 0:60', () => {
    expect(formatTime(59.9)).toBe('1:00')
    expect(formatTime(3600)).toBe('1:00:00')
    expect(formatTime(3725)).toBe('1:02:05')
    expect(formatTime(7)).toBe('0:07')
  })

  it('shows a faster time against the best as minus', () => {
    expect(formatDiff(-12)).toBe('−0:12')
    expect(formatDiff(65)).toBe('+1:05')
  })

  it('compares a finish with the best time, and says nothing after a Forfeit', () => {
    expect(bestLine(null, 700, false)).toBeNull()
    expect(bestLine(700, null, true)).toBe('First finish · now your best')
    expect(bestLine(688, 700, true)).toBe('New best · −0:12 on 11:40')
    expect(bestLine(721, 700, false)).toBe('Best stays 11:40 · +0:21')
  })

  it('words each trap state, and says nothing when no trap is near', () => {
    const view = (state: 'none' | 'warn' | 'braking' | 'cleared' | 'busted') => ({ state, targetKmh: 28, metersToCorner: 82, penaltySeconds: 6.5 })
    expect(trapBanner(view('warn'), 41)?.text).toBe('Brake to 28 km/h · 80 m')
    expect(trapBanner(view('braking'), 41.2)?.text).toBe('Ease off · 41 → 28 km/h · trainer braking')
    expect(trapBanner(view('cleared'), 25)?.text).toBe('✓ Cleared')
    expect(trapBanner(view('busted'), 40)).toEqual({ text: '✕ Too fast · +6.5 s', tone: 'bad' })
    expect(trapBanner(view('none'), 40)).toBeNull()
  })
})

describe('route profile', () => {
  const layout: RouteLayout = {
    id: 'route-x', name: 'X', lengthMeters: 40, climbMeters: 4, stepMeters: 10,
    slopes: [0.1, 0.1, -0.1, -0.1], traps: [{ id: 't', brakeMeters: 5, cornerMeters: 30, exitMeters: 38, targetKmh: 25 }],
  }

  it('rises with positive slopes, falls with negative ones, and puts traps by distance', () => {
    const { heights, traps } = routeProfile(layout, 5)
    expect(heights).toEqual([0, 0.5, 1, 0.5, 0])
    expect(traps).toEqual([0.75])
  })
})
