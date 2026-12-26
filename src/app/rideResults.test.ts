import { routes } from '../race/routes'
import { createRace, setDifficulty, stepRace } from '../racing/raceSim'
import { raceResult, routeRideEnd } from './rideResults'
import { startRoute } from '../route/routeSim'

describe('a Race result', () => {
  it('carries the level that sets the Rep, not the one the Race ended on', () => {
    let race = createRace(1e5, 3)
    for (let i = 0; i < 400; i++) race = stepRace(race, 0.1, 1)
    race = setDifficulty(race, 9)
    for (let i = 0; i < 400; i++) race = stepRace(race, 0.1, 1)
    const result = raceResult({
      race,
      track: 'furnace',
      laps: 1,
      lapMeters: 8000,
      lapTimes: [],
      warmupSeconds: 0,
      onTrainer: false,
      recorder: null,
      virtualDistanceMeters: 0,
    })
    expect(result.difficulty).toBe(4)
  })
})

describe('a Time Trial result', () => {
  const layout = routes.find((r) => r.loop)!
  const state = startRoute(layout, { ftp: 200, riderKg: 75 }, 2, { runUp: 200 })
  const ended = (lapTimes: number[]) =>
    routeRideEnd({
      state,
      forfeited: true,
      lapTimes,
      onTrainer: false,
      trainerDistanceMeters: undefined,
      recording: undefined,
    }).result

  it('keeps the run-up time apart from the timed laps, once the line is reached', () => {
    expect(ended([20, 90])).toMatchObject({ runUpSeconds: 20, lapTimes: [90] })
    expect(ended([]).runUpSeconds).toBeUndefined()
  })
})
