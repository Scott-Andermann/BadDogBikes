import { dashes, nearest, placeLabels, thin, ticks } from './geometry'

const line = (...ys: (number | null)[]) => ys.map((y, x) => ({ x, y }))

describe('thin', () => {
  it('returns short input unchanged', () => {
    expect(thin(line(1, null, 3), 3)).toEqual(line(1, null, 3))
    expect(thin([], 150)).toEqual([])
  })

  it('takes the mean of each bucket and keeps a gap as a gap', () => {
    expect(thin(line(1, 3, null, null, 8, null), 3)).toEqual([
      { x: 0.5, y: 2 },
      { x: 2.5, y: null },
      { x: 4.5, y: 8 },
    ])
  })

  it('never returns more than asked for', () => {
    expect(thin(line(...Array.from({ length: 1000 }, () => 1)), 150)).toHaveLength(150)
  })
})

describe('ticks', () => {
  it('picks round numbers inside the range', () => {
    expect(ticks(0, 338, 4)).toEqual([0, 100, 200, 300])
    expect(ticks(-2.3, 1.8, 8)).toEqual([-2, -1, 0, 1])
    expect(ticks(0, 0.3, 3)).toEqual([0, 0.1, 0.2, 0.3])
  })

  it('copes with a flat or empty range', () => {
    expect(ticks(5, 5, 4)).toEqual([5])
    expect(ticks(Infinity, -Infinity, 4)).toEqual([])
  })
})

describe('nearest', () => {
  it('skips nulls', () => {
    expect(nearest(line(10, null, null, 40), 1.4)).toEqual({ x: 0, y: 10 })
    expect(nearest(line(null, null), 0)).toBeNull()
    expect(nearest([], 0)).toBeNull()
  })
})

describe('dashes', () => {
  it('carries the dash across a joint', () => {
    const pieces = dashes(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 20, y: 0 },
      ],
      6,
      4,
    )
    expect(pieces.map(([from, to]) => [from.x, to.x])).toEqual([
      [0, 3],
      [3, 6],
      [10, 16],
    ])
  })
})

describe('placeLabels', () => {
  const inside = (boxes: { left: number; top: number; width: number }[]) => {
    for (const { left, top, width } of boxes) {
      expect(left).toBeGreaterThanOrEqual(0)
      expect(left + width).toBeLessThanOrEqual(300)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(top).toBeLessThanOrEqual(100 - 14)
    }
  }

  it('keeps labels at the corners inside the chart', () => {
    inside(
      placeLabels(
        [
          { x: 2, y: 2, label: 'Your Attack' },
          { x: 298, y: 98, label: 'Spill' },
        ],
        300,
        100,
      ),
    )
  })

  it('moves a label off its neighbour', () => {
    const [a, b] = placeLabels(
      [
        { x: 150, y: 50, label: 'Your Attack' },
        { x: 156, y: 50, label: 'Card' },
      ],
      300,
      100,
    )
    inside([a!, b!])
    expect(Math.abs(a!.top - b!.top)).toBeGreaterThanOrEqual(14)
  })
})
