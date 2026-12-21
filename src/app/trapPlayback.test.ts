import type { RouteLayout } from '../race/routes'
import { startRoute } from '../route/routeSim'
import { judgeTraps } from '../route/speedTraps'
import { createTrapPlaybackQueue } from './trapPlayback'

const layout: RouteLayout = {
  id: 'test', name: 'Test', lengthMeters: 500, climbMeters: 0, stepMeters: 10,
  slopes: Array(50).fill(0),
  traps: [
    { id: 'first', brakeMeters: 220, cornerMeters: 300, exitMeters: 310, targetKmh: 30 },
    { id: 'second', brakeMeters: 245, cornerMeters: 325, exitMeters: 335, targetKmh: 25 },
  ],
}
const rider = startRoute(layout, { ftp: 250, riderKg: 75 })

it('consumes a cue only when playback starts, so resuming cannot replay it', () => {
  const queue = createTrapPlaybackQueue()
  queue.observe({ ...rider, meters: 270 })
  const preparing = queue.peek()!
  expect(preparing.sound).toBe('upcoming')
  expect(queue.peek()).toBe(preparing)
  expect(queue.start(preparing)).toBe(true)
  expect(queue.peek()).toBeUndefined()
  expect(queue.start(preparing)).toBe(false)
})

it('rejects a prepared approach after its corner passes and preserves results and later approaches', () => {
  const queue = createTrapPlaybackQueue()
  queue.observe({ ...rider, meters: 270 })
  const expired = queue.peek()!
  queue.observe(judgeTraps({ ...rider, meters: 301 }))
  expect(queue.start(expired)).toBe(false)
  const clear = queue.peek()!
  expect(clear.sound).toBe('cleared')
  expect(queue.start(clear)).toBe(true)
  expect(queue.peek()?.sound).toBe('upcoming')
})
