import { startRoute } from '../route/routeSim'
import { createTrapCueTracker, judgeTraps, trapSigns } from '../route/speedTraps'
import type { RouteLayout } from '../race/routes'
import { createTrapAnnouncementTracker, bestLine, formatDiff, formatTime, routeProfile, stopText, trapBanner, trapLine } from './routeFormat'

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
    const view = (state: 'none' | 'warn' | 'ready' | 'braking' | 'cleared' | 'busted') => ({ state, targetKmh: 28, metersToCorner: 82, spill: 'spinout' as const })
    expect(trapBanner(view('warn'))?.text).toBe('Corner ahead · 28 km/h · 80 m')
    expect(trapBanner(view('ready'))?.text).toBe('Hold 28 km/h or less · 80 m')
    expect(trapBanner(view('cleared'))?.text).toBe('✓ Cleared')
    expect(trapBanner(view('busted'))).toEqual({ text: '✕ Too fast · Spinout', tone: 'bad' })
    expect(trapBanner(view('none'))).toBeNull()
  })

  it('tells a rider who pedals during a repair to stop, and counts down for one who does not', () => {
    const repair = { kind: 'repair' as const, issue: 'chain' as const, seconds: 9 }
    expect(stopText({ ...repair, pedaling: true }, 0)).toMatchObject({ small: 'Dropped chain', big: 'STOP PEDALING', tone: 'bad' })
    expect(stopText({ ...repair, pedaling: false }, 0)).toMatchObject({ small: 'Dropped chain', big: '9', tone: 'info' })
  })
})

describe('a Speed Trap on the summary', () => {
  const pass = (cleared: boolean, penaltySeconds = 0) => ({ index: 0, cleared, penaltySeconds, speedKmh: cleared ? 27 : 37, at: 10 })

  it('names the Spill when there was only one lap', () => {
    expect(trapLine([{ ...pass(false), spill: 'flat' }])).toBe('✕ 37 km/h · Flat tire')
    expect(trapLine([pass(true), { ...pass(false), spill: 'flat' }])).toBe('✕ Cleared 1 of 2')
  })

  it('still adds up the penalties of a Ride saved before Spills, and keeps the corner speed when there was only one', () => {
    expect(trapLine([])).toBe('not reached')
    expect(trapLine([pass(true)])).toBe('✓ Cleared')
    expect(trapLine([pass(false, 6.5)])).toBe('✕ 37 km/h · +6.5 s')
    expect(trapLine([pass(true), pass(true)])).toBe('✓ Cleared 2×')
    expect(trapLine([pass(true), pass(false, 6.5), pass(false, 2.5)])).toBe('✕ Cleared 1 of 3 · +9.0 s')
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

const closeCorners: RouteLayout = {
    id: 'close', name: 'Close', lengthMeters: 500, climbMeters: 0,
    stepMeters: 10, slopes: Array(50).fill(0), traps: [
      { id: 'first', brakeMeters: 220, cornerMeters: 300, exitMeters: 305, targetKmh: 36 },
      { id: 'second', brakeMeters: 240, cornerMeters: 330, exitMeters: 350, targetKmh: 25 },
    ],
  }

it('announces a close corner and previous result independently as each changes', () => {
  const rider = startRoute(closeCorners, { ftp: 250, riderKg: 75 })
  const tracker = createTrapAnnouncementTracker()
  const braking = judgeTraps({ ...rider, meters: 301, speed: 10, seconds: 1 })
  expect(tracker(braking)).toBe('Braking zone. Stop pedaling to slow to 25 kilometers per hour. Speed Trap cleared.')
  const ready = judgeTraps({ ...braking, speed: 6, seconds: 2 })
  expect(tracker(ready)).toBe('Slow enough. Hold 25 kilometers per hour or less to the corner.')
  expect(tracker({ ...ready, meters: 310, seconds: 10 })).toBe('')
  expect(tracker(ready)).toBe('')
})

it('gives repair instructions before announcing a nearby corner', () => {
  const rider = startRoute(closeCorners, { ftp: 250, riderKg: 75 })
  const tracker = createTrapAnnouncementTracker()
  const sounds = createTrapCueTracker()
  const spill = judgeTraps({ ...rider, meters: 301, speed: 17, seconds: 1 })
  const repairing = { ...spill, speed: 0 }
  const announcement = tracker(repairing)
  expect(announcement).toMatch(/^Too fast\./)
  expect(announcement).toContain('Stop pedaling until it is fixed.')
  expect(announcement).not.toContain('Hold')
  expect(sounds(repairing)).toEqual(['failed'])
  expect(trapSigns(repairing)).toEqual([{ index: 0, state: 'busted' }])

  const repaired = { ...repairing, seconds: 17, traps: { ...repairing.traps, spill: null } }
  expect(tracker(repaired)).toBe('Slow enough. Hold 25 kilometers per hour or less to the corner.')
  expect(tracker(repaired)).toBe('')
  expect(sounds(repaired)).toEqual(['upcoming'])
  expect(trapSigns(repaired)).toEqual([{ index: 1, state: 'ready' }])
})
