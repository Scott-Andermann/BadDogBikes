import type { RouteLayout } from '../race/routes'
import { startRoute } from '../route/routeSim'
import { judgeTraps } from '../route/speedTraps'
import { createTrapPlaybackQueue } from './trapPlayback'
import { playTrapClip } from './trapPlayer'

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
  const warning = queue.peek()!
  expect(warning.sound).toBe('upcoming')
  expect(queue.start(warning)).toBe(true)
  const clear = queue.peek()!
  expect(clear.sound).toBe('cleared')
  expect(queue.start(clear)).toBe(true)
  expect(queue.peek()).toBeUndefined()
})

it('waits for re-entry to play an unplayed warning and gives a started warning only once', () => {
  const queue = createTrapPlaybackQueue()
  const fast = { ...rider, meters: 215, speed: 13 }
  const slow = { ...fast, speed: 2 }
  queue.observe(fast)
  const warning = queue.peek()!
  expect(warning.sound).toBe('upcoming')
  queue.observe(slow)
  expect(queue.peek()).toBeUndefined()
  expect(queue.start(warning)).toBe(false)
  queue.observe(fast)
  expect(queue.start(queue.peek()!)).toBe(true)
  queue.observe(slow)
  queue.observe(fast)
  expect(queue.peek()).toBeUndefined()
})

it('plays the next warning after a stalled clear, before the next corner is crossed', async () => {
  jest.useFakeTimers()
  try {
    const road = { ...layout, traps: [layout.traps[0]!, { ...layout.traps[1]!, cornerMeters: 380, exitMeters: 390 }] }
    const cleared = judgeTraps({ ...rider, layout: road, meters: 301 })
    const queue = createTrapPlaybackQueue()
    queue.observe(cleared)
    const result = queue.peek()!
    expect(result.sound).toBe('cleared')
    const played: string[] = []
    const playback = playTrapClip({
      prepare: async () => {},
      start() {
        if (!queue.start(result)) return false
        played.push(result.sound)
        return true
      },
      stop() {},
      onFinish: () => () => {},
    }, () => {
      const next = queue.peek()
      if (next && queue.start(next)) played.push(next.sound)
    }, 800)
    await Promise.resolve()
    jest.advanceTimersByTime(100)
    queue.observe({ ...cleared, speed: 13 })
    playback.yieldTo(() => queue.peek()?.sound === 'upcoming', 220)
    jest.advanceTimersByTime(120)
    expect(played).toEqual(['cleared', 'upcoming'])
    expect(queue.peek()).toBeUndefined()
  } finally {
    jest.useRealTimers()
  }
})
