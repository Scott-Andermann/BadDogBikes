import AsyncStorage from '@react-native-async-storage/async-storage'
import type { RouteLayout } from '../race/routes'
import type { GhostLap } from '../route/ghost'
import { clearGhosts, loadGhost, openGhost } from './ghostStore'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const layout: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  loop: true,
  lengthMeters: 100,
  climbMeters: 0,
  stepMeters: 10,
  slopes: [0],
  traps: [],
}
const lap = (seconds: number): GhostLap => ({
  seconds,
  samples: [
    { t: 0, meters: 0, power: 200, speed: 5 },
    { t: seconds, meters: 100, power: 200, speed: 5 },
  ],
})

beforeEach(() => AsyncStorage.clear())

it('keeps the best lap across a restart and only replaces it with a strictly faster one', async () => {
  const ghost = openGhost(layout, 'trainer')
  await ghost.offer(lap(20))
  await ghost.offer(lap(25))
  await ghost.offer({ ...lap(20), samples: lap(20).samples.map((s) => ({ ...s, power: 999 })) })
  expect((await loadGhost(layout, 'trainer')).best).toEqual(lap(20))

  await openGhost(layout, 'trainer').offer(lap(18))
  expect((await loadGhost(layout, 'trainer')).best).toEqual(lap(18))
})

it('keeps trainer laps, pad laps and each Route apart', async () => {
  await openGhost(layout, 'pads').offer(lap(10))
  expect((await loadGhost(layout, 'trainer')).best).toBeNull()
  expect((await loadGhost({ ...layout, id: 'route-other' }, 'pads')).best).toBeNull()
})

it('counts attempts without losing the best lap', async () => {
  await openGhost(layout, 'pads').offer(lap(20))
  const ghost = openGhost(layout, 'pads')
  await ghost.countAttempt()
  await ghost.countAttempt()
  expect(await loadGhost(layout, 'pads')).toEqual({ attempts: 2, best: lap(20) })
})

it('keeps the lap in memory through a failed save and writes it with the next one', async () => {
  const ghost = openGhost(layout, 'pads')
  ;(AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('full'))
  await ghost.offer(lap(20))
  expect(ghost.best()).toEqual(lap(20))
  expect((await loadGhost(layout, 'pads')).best).toBeNull()

  await ghost.countAttempt()
  expect((await loadGhost(layout, 'pads')).best).toEqual(lap(20))
})

it('loses every ghost, and nothing else, when the save is reset', async () => {
  await openGhost(layout, 'pads').offer(lap(20))
  await openGhost(layout, 'trainer').offer(lap(20))
  await AsyncStorage.setItem('badDogBikes.ride.v1.1', 'kept')
  await clearGhosts()
  expect(await AsyncStorage.getAllKeys()).toEqual(['badDogBikes.ride.v1.1'])
})
