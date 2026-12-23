import type { RouteLayout } from '../race/routes'
import { routeRideEnd, addLapTimes } from '../app/rideResults'
import { createLapRecorder, type GhostLap } from './ghost'
import { startRoute, stepRoute, type RouteState } from './routeSim'

const trap = (id: string, cornerMeters: number, targetKmh: number) => ({
  id,
  brakeMeters: cornerMeters - 50,
  cornerMeters,
  exitMeters: cornerMeters + 10,
  targetKmh,
})

/** A 1 km loop: the first trap is before the run-up, the second is in it. */
const loop: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: 1000,
  climbMeters: 5,
  stepMeters: 10,
  slopes: Array.from({ length: 100 }, () => 0),
  traps: [trap('early', 400, 80), trap('run-up', 900, 80)],
}

const rider = { ftp: 250, riderKg: 75 }

function ride(state: RouteState, until: (s: RouteState) => boolean) {
  const lapTimes: number[] = []
  const laps: GhostLap[] = []
  const recorder = createLapRecorder()
  while (!state.finished && !until(state)) {
    const next = stepRoute(state, 0.1, { pedaling: true, push: false })
    addLapTimes(lapTimes, state, next)
    const lap = recorder.step(state, next)
    if (lap) laps.push(lap)
    state = next
  }
  return { state, lapTimes, laps }
}

const end = (r: ReturnType<typeof ride>, forfeited: boolean) =>
  routeRideEnd({
    state: r.state,
    forfeited,
    lapTimes: r.lapTimes,
    onTrainer: false,
    trainerDistanceMeters: undefined,
    recording: undefined,
  })

describe('a Time Trial', () => {
  const trial = () => startRoute(loop, rider, 2, { runUp: 200 })

  it('starts from a standstill 200 m before the line', () => {
    expect(trial()).toMatchObject({ meters: 800, speed: 0 })
  })

  it('judges the traps from the run-up on, and none behind the start', () => {
    const { state } = ride(trial(), () => false)
    // The run-up trap, then both traps on each of the two laps.
    expect(state.traps.results.map((r) => r.index % 2)).toEqual([1, 0, 1, 0, 1])
  })

  it('rides the chosen laps after the line, and times every one from line to line', () => {
    const done = ride(trial(), () => false)
    expect(done.state.meters).toBe(3000)
    const { result } = end(done, false)
    expect(result).toMatchObject({
      laps: 2,
      lengthMeters: 2000,
      climbMeters: 10,
      virtualDistanceMeters: 2200,
      finishSeconds: null,
      timeTrial: { finished: true },
    })
    expect(result.lapTimes).toHaveLength(2)
    expect(result.lapTimes).toEqual(done.laps.map((l) => expect.closeTo(l.seconds, 5)))
  })

  it('keeps no lap time for a lap cut short', () => {
    const quit = ride(trial(), (s) => s.meters > 2500)
    const { result } = end(quit, true)
    expect(result.timeTrial).toMatchObject({ finished: false })
    expect(result.lapTimes).toHaveLength(1)
    expect(quit.laps).toHaveLength(1)
  })

  it('cannot be ridden on a Route that is not a loop', () => {
    const state = startRoute({ ...loop, loop: false }, rider, 1, { runUp: 200 })
    expect(state).toMatchObject({ meters: 0, laps: 1 })
    expect(state.runUp).toBeUndefined()
  })

  it('leaves an ordinary Route Ride starting at the line with its total time', () => {
    const done = ride(startRoute(loop, rider, 2), () => false)
    const { result } = end(done, false)
    expect(result.finishSeconds).toBeCloseTo(done.state.seconds)
    expect(result.timeTrial).toBeUndefined()
    // Its first lap starts from a standstill, so only the second can be the ghost.
    expect(done.laps).toHaveLength(1)
  })
})
