import { createRace, setDifficulty, stepRace } from '../racing/raceSim'
import { raceResult } from './rideResults'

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
