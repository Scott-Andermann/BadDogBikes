import type { RouteLayout } from '../race/routes'
import {
  createLapRecorder,
  ghostGap,
  ghostMeters,
  layoutRevision,
  readGhost,
  type GhostLap,
} from './ghost'
import { startRoute, type RouteState } from './routeSim'

const loop: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: 100,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: 10 }, () => 0),
  traps: [],
}

const at = (seconds: number, meters: number, power = 200, speed = 10): RouteState => ({
  ...startRoute(loop, { ftp: 250, riderKg: 75 }, 5),
  seconds,
  meters,
  power,
  speed,
})

/** Feeds the states in order and gathers the laps the recorder reports. */
function record(...states: RouteState[]): GhostLap[] {
  const recorder = createLapRecorder()
  const laps: GhostLap[] = []
  for (let i = 1; i < states.length; i++) {
    const lap = recorder.step(states[i - 1]!, states[i]!)
    if (lap) laps.push(lap)
  }
  return laps
}

describe('recording a lap', () => {
  it('times it from line to line, interpolating where the line was crossed', () => {
    // Crosses 100 m at 10.5 s and 200 m at 21.5 s.
    const [lap] = record(at(0, 0), at(10, 95), at(11, 105), at(21, 195), at(22, 205))
    expect(lap!.seconds).toBeCloseTo(11)
    expect(lap!.samples[0]).toMatchObject({ t: 0, meters: 0 })
    expect(lap!.samples.at(-1)!.t).toBeCloseTo(11)
    expect(lap!.samples.at(-1)!.meters).toBe(100)
  })

  it('records timestamped power, speed and lap position', () => {
    const [lap] = record(at(10, 95), at(11, 105), at(16, 150, 310, 12), at(22, 205))
    const sample = lap!.samples.find((s) => s.meters === 50)!
    expect(sample).toMatchObject({ power: 310, speed: 12 })
    expect(sample.t).toBeCloseTo(5.5)
  })

  it('never reports the first lap, which starts from a standstill', () => {
    expect(record(at(0, 0), at(10, 95), at(11, 105))).toEqual([])
  })

  it('never reports a lap left unfinished', () => {
    expect(record(at(10, 95), at(11, 105), at(21, 195))).toEqual([])
  })

  it('keeps about one sample a second however finely the Ride is stepped', () => {
    const states = Array.from({ length: 301 }, (_, i) => at(i / 10, 90 + i / 2))
    const [lap] = record(...states)
    expect(lap!.seconds).toBeCloseTo(20)
    expect(lap!.samples.length).toBeLessThanOrEqual(22)
  })

  it('drops a lap too long to store', () => {
    expect(record(at(0, 95), at(1, 105), at(5000, 205))).toEqual([])
  })
})

const lap: GhostLap = {
  seconds: 20,
  samples: [
    { t: 0, meters: 0, power: 200, speed: 4 },
    { t: 10, meters: 40, power: 200, speed: 5 },
    { t: 20, meters: 100, power: 200, speed: 6 },
  ],
}

describe('replaying a lap', () => {
  it('puts the ghost where the lap was that long after the line', () => {
    expect(ghostMeters(lap, 0)).toBe(0)
    expect(ghostMeters(lap, 5)).toBeCloseTo(20)
    expect(ghostMeters(lap, 15)).toBeCloseTo(70)
    expect(ghostMeters(lap, 20)).toBe(100)
  })

  it('takes the ghost off the road once it has finished', () => {
    expect(ghostMeters(lap, 20.1)).toBeNull()
  })

  it('gives the gap as the time between the rider and the ghost at the same spot', () => {
    // The ghost was at 70 m after 15 s.
    expect(ghostGap(lap, 70, 16.4)).toBeCloseTo(1.4)
    expect(ghostGap(lap, 70, 13)).toBeCloseTo(-2)
  })
})

describe('reading a stored lap', () => {
  const stored = (over: object = {}, layout = loop) =>
    JSON.stringify({
      version: 1,
      revision: layoutRevision(layout),
      attempts: 3,
      best: lap,
      ...over,
    })

  it('reads back the lap and the number of attempts', () => {
    expect(readGhost(stored(), loop)).toEqual({ attempts: 3, best: lap })
  })

  it('starts empty when the Route has been changed since', () => {
    const moved = { ...loop, slopes: [0.05, ...loop.slopes.slice(1)] }
    expect(readGhost(stored(), moved)).toEqual({ attempts: 0, best: null })
  })

  it.each([
    ['nothing stored', null],
    ['broken text', '{"version":1,'],
    ['another version', stored({ version: 2 })],
    ['no samples', stored({ best: { seconds: 20, samples: [] } })],
    [
      'time running backwards',
      stored({ best: { seconds: 20, samples: [lap.samples[0], lap.samples[2], lap.samples[1]] } }),
    ],
    [
      'a lap that stops short of the line',
      stored({ best: { seconds: 10, samples: lap.samples.slice(0, 2) } }),
    ],
    [
      'a sample that is not a number',
      stored({
        best: {
          seconds: 20,
          samples: [lap.samples[0], { t: 10, meters: null, power: 1, speed: 1 }, lap.samples[2]],
        },
      }),
    ],
    ['a time that is not the last sample', stored({ best: { ...lap, seconds: 12 } })],
  ])('has no ghost for %s', (_, raw) => {
    expect(readGhost(raw, loop).best).toBeNull()
  })
})
