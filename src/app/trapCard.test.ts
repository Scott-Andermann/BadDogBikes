import type { RouteLayout, SpeedTrap } from '../race/routes'
import { startRoute, stepRoute, type RouteState } from '../route/routeSim'
import { spillFor } from '../route/spill'
import type { TrapResult } from '../route/speedTraps'
import { trapAnnouncements, trapCard } from './trapCard'

const trap = (n: number, cornerMeters: number, targetKmh: number): SpeedTrap => ({
  id: `trap-${n}`,
  brakeMeters: cornerMeters - 60,
  cornerMeters,
  exitMeters: cornerMeters + 15,
  targetKmh,
})
const layout: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  lengthMeters: 800,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: 80 }, () => 0),
  traps: [trap(1, 300, 22), trap(2, 364, 17)],
}
const at = (over: Partial<RouteState>): RouteState => ({
  ...startRoute(layout, { ftp: 250, riderKg: 75 }),
  power: 190,
  cadence: 90,
  ...over,
})
const passed = (over: Partial<TrapResult> = {}): TrapResult => ({
  index: 0,
  cleared: true,
  spill: null,
  speedKmh: 21,
  at: 50,
  ...over,
})

describe('the Speed Trap card', () => {
  it('goes from the warning to a countdown, to stop, to coasting, to the result', () => {
    let s = at({ meters: 190, speed: 9 })
    const seen: string[] = []
    let stopping = 0
    for (let i = 0; i < 400 && s.traps.results.length === 0; i++) {
      const card = trapCard(s)
      const text = card
        ? `${card.symbol} ${card.big}${card.count === null ? '' : ` ${card.count}`}`
        : 'nothing'
      if (seen.at(-1) !== text) seen.push(text)
      if (card?.big === 'STOP PEDALING') stopping++
      s = stepRoute(s, 0.1, { pedaling: stopping < 5, push: false })
    }
    expect(seen).toEqual([
      'nothing',
      'slow 22 km/h',
      'slow STOP IN 5',
      'slow STOP IN 4',
      'slow STOP IN 3',
      'slow STOP IN 2',
      'slow STOP IN 1',
      'stop STOP PEDALING',
      'check KEEP COASTING',
    ])
    expect(trapCard({ ...s, traps: { ...s.traps, next: 2 } })).toMatchObject({
      symbol: 'check',
      big: 'CLEARED',
      result: null,
    })
  })

  it('shows the next warning and the last result together when two traps are close', () => {
    const close = at({
      meters: 305,
      speed: 7,
      seconds: 51,
      traps: { next: 1, brakingSince: null, results: [passed()] },
    })
    expect(trapCard(close)).toMatchObject({
      symbol: 'slow',
      result: { text: 'Cleared', cleared: true },
    })
    expect(trapCard({ ...close, seconds: 53 })).toMatchObject({ symbol: 'slow', result: null })

    const failed = {
      ...close,
      traps: {
        ...close.traps,
        results: [passed({ cleared: false, spill: 'fishtail', speedKmh: 26 })],
      },
    }
    expect(trapCard(failed)).toMatchObject({
      symbol: 'slow',
      result: { text: 'Fishtail', cleared: false },
    })
  })

  it('puts a result away after a moment, however slowly the rider leaves the corner', () => {
    const s = at({
      meters: 302,
      speed: 2,
      seconds: 52,
      traps: { next: 2, brakingSince: null, results: [passed()] },
    })
    expect(trapCard(s)).toMatchObject({ big: 'CLEARED' })
    expect(trapCard({ ...s, meters: 304, seconds: 53 })).toBeNull()
  })

  it('leaves the approach to the road surface without prompts, but still shows results and repairs', () => {
    const near = at({ meters: 270, speed: 9 })
    expect(trapCard(near)).not.toBeNull()
    expect(trapCard(near, false)).toBeNull()

    const lucky = at({
      meters: 305,
      speed: 7,
      seconds: 51,
      traps: { next: 1, brakingSince: null, results: [passed({ lucky: true, speedKmh: 27 })] },
    })
    expect(trapCard(lucky, false)).toMatchObject({
      symbol: 'check',
      small: '5 km/h over the limit',
      big: 'MADE IT!',
    })

    const spill = { ...spillFor(0, 60, 22)!, kind: 'chain' as const, repair: 8.2 }
    expect(
      trapCard(
        at({ meters: 303, speed: 0, traps: { next: 1, brakingSince: null, spill, results: [] } }),
        false,
      ),
    ).toMatchObject({ big: 'STOP PEDALING' })
  })

  it('asks a rider who is slow enough to hold it', () => {
    expect(trapCard(at({ meters: 280, speed: 5 }))).toMatchObject({
      symbol: 'check',
      big: 'HOLD IT',
      small: '22 km/h or less',
    })
  })

  it('keeps a warning the rider has to act on in sight during a slide', () => {
    const spill = spillFor(0, 26, 22)!
    const s = at({
      meters: 305,
      speed: 7,
      seconds: 50.4,
      traps: {
        next: 1,
        brakingSince: null,
        spill,
        results: [passed({ cleared: false, spill: spill.kind, speedKmh: 26 })],
      },
    })
    expect(trapCard(s)).toMatchObject({
      symbol: 'slow',
      result: { text: 'Fishtail', cleared: false },
    })
  })

  it('names the Spill and how far over the target it was when the next corner needs nothing yet', () => {
    const spill = spillFor(0, 31, 22)!
    const s = at({
      meters: 303,
      speed: 4,
      seconds: 50.4,
      traps: {
        next: 1,
        brakingSince: null,
        spill,
        results: [passed({ cleared: false, spill: spill.kind, speedKmh: 31 })],
      },
    })
    expect(trapCard(s)).toMatchObject({ symbol: 'cross', small: '9 km/h too fast', big: 'SPINOUT' })
  })

  it('counts a repair down while the pedals are still, and tells a rider who pedals to stop', () => {
    const spill = { ...spillFor(0, 60, 22)!, kind: 'chain' as const, repair: 8.2 }
    const s = at({
      meters: 303,
      speed: 0,
      seconds: 60,
      power: 0,
      traps: {
        next: 1,
        brakingSince: null,
        spill,
        results: [passed({ cleared: false, spill: 'chain', speedKmh: 60 })],
      },
    })
    expect(trapCard(s)).toMatchObject({ small: 'Dropped chain', big: 'FIXING IT', count: 9 })
    expect(trapCard({ ...s, power: 190 })).toMatchObject({
      symbol: 'stop',
      small: 'Dropped chain · 9 s left',
      big: 'STOP PEDALING',
      count: null,
    })
  })
})

describe('what a screen reader says about a Speed Trap', () => {
  it('stays the same through a countdown, and keeps the result apart so neither is read twice', () => {
    let s = at({ meters: 215, speed: 9 })
    const said: string[] = []
    for (let i = 0; i < 80; i++) {
      const { approach } = trapAnnouncements(trapCard(s))
      if (said.at(-1) !== approach) said.push(approach)
      s = stepRoute(s, 0.1, { pedaling: true, push: false })
    }
    expect(said).toEqual([
      'Speed Trap ahead. Slow to 22 kilometers per hour.',
      'Stop pedaling to slow to 22 kilometers per hour.',
    ])

    const close = at({
      meters: 305,
      speed: 7,
      seconds: 51,
      traps: { next: 1, brakingSince: null, results: [passed()] },
    })
    expect(trapAnnouncements(trapCard(close))).toEqual({
      approach: 'Speed Trap ahead. Slow to 17 kilometers per hour.',
      result: 'Speed Trap cleared.',
    })
    expect(trapAnnouncements(null)).toEqual({ approach: '', result: '' })
  })
})
