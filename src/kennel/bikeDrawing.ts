// The loading screen's neon bike: straight segments, each with the share of the drawing during which it appears.

type Point = readonly [number, number]
export type Segment = {
  x1: number
  y1: number
  x2: number
  y2: number
  wheel: boolean
  start: number
  end: number
}

/** The box the points below sit in. */
export const bikeBox = { x: 22, y: 54, width: 276, height: 170 }

const wheelShare = 0.18
const wheelSides = 32
const wheelRadius = 44
const axles: Point[] = [
  [70, 176],
  [250, 176],
]

/** One pen. A new stroke only starts where the pen went back along a line that is already lit. */
const strokes: Point[][] = [
  [
    [250, 176],
    [216, 89],
    [204, 58],
    [230, 52],
  ],
  [
    [216, 89],
    [112, 96],
    [107, 80],
    [126, 80],
    [90, 80],
  ],
  [
    [112, 96],
    [70, 176],
    [140, 176],
    [112, 96],
  ],
  [
    [140, 176],
    [222, 105],
  ],
  [
    [140, 176],
    [158, 196],
    [169, 196],
  ],
]

const lines = (points: Point[]) =>
  points.slice(1).map(([x2, y2], i) => ({ x1: points[i]![0], y1: points[i]![1], x2, y2 }))

/** Both wheels are drawn together. */
const wheels: Segment[] = axles.flatMap(([x, y]) => {
  const rim = Array.from({ length: wheelSides + 1 }, (_, i): Point => {
    const turn = (i / wheelSides) * 2 * Math.PI - Math.PI / 2
    return [x + wheelRadius * Math.cos(turn), y + wheelRadius * Math.sin(turn)]
  })
  return lines(rim).map((line, i) => ({
    ...line,
    wheel: true,
    start: (i / wheelSides) * wheelShare,
    end: ((i + 1) / wheelSides) * wheelShare,
  }))
})

const penLines = strokes.flatMap(lines)
const lengthOf = (l: { x1: number; y1: number; x2: number; y2: number }) =>
  Math.hypot(l.x2 - l.x1, l.y2 - l.y1)
const penLength = penLines.reduce((sum, line) => sum + lengthOf(line), 0)

let drawnTo = wheelShare
const pen: Segment[] = penLines.map((line) => {
  const start = drawnTo
  drawnTo += (lengthOf(line) / penLength) * (1 - wheelShare)
  return { ...line, wheel: false, start, end: drawnTo }
})

export const segments: Segment[] = [...wheels, ...pen]

/** How far to draw and how long to take. A phone reports no download, and a web one may not know its size. */
export function drawTarget(
  web: boolean,
  loading?: { share: number | null; done: boolean },
): { to: number; ms: number } {
  if (!web) return { to: 1, ms: 3000 }
  if (loading?.done) return { to: 1, ms: 400 }
  if (loading?.share != null) return { to: loading.share, ms: 400 }
  return { to: 1, ms: 8000 }
}
