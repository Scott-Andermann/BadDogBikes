import { visibleLapTime } from './lapTimeBanner'
import { restoreProfile } from './profile'

it('shows a crossing for five seconds in real time and honors Off immediately', () => {
  const times = [50, 48]
  expect(visibleLapTime('all', times, 4_999, undefined)).toBe(48)
  expect(visibleLapTime('all', times, 5_000, undefined)).toBeUndefined()
  expect(visibleLapTime('off', times, 0, null)).toBeUndefined()
})

it('only shows a PB when the lap beats saved and in-race times', () => {
  expect(visibleLapTime('personalBest', [49], 0, null)).toBe(49)
  expect(visibleLapTime('personalBest', [49], 0, undefined)).toBeUndefined()
  expect(visibleLapTime('personalBest', [50, 49], 0, 49)).toBeUndefined()
  expect(visibleLapTime('personalBest', [48, 49], 0, 50)).toBeUndefined()
  expect(visibleLapTime('personalBest', [50, 48], 0, 49)).toBe(48)
})

it('defaults older profiles to Every lap and restores an explicit setting', () => {
  expect(restoreProfile({}).lapTimeDisplay).toBe('all')
  expect(restoreProfile({ lapTimeDisplay: 'off' }).lapTimeDisplay).toBe('off')
  expect(restoreProfile({ lapTimeDisplay: 'personalBest' }).lapTimeDisplay).toBe('personalBest')
})
