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

it.each(['cleared', 'upcoming'] as const)('plays the next warning after a stalled %s cue', async (sound) => {
  jest.useFakeTimers()
  try {
    const road = { ...layout, traps: [layout.traps[0]!, { ...layout.traps[1]!, cornerMeters: 380, exitMeters: 390 }] }
    const cleared = judgeTraps({ ...rider, layout: road, meters: 301 })
    const queue = createTrapPlaybackQueue()
    queue.observe(sound === 'cleared' ? cleared : { ...cleared, traps: rider.traps, meters: 270 })
    const first = queue.peek()!
    expect(first.sound).toBe(sound)
    const played: string[] = []
    const playback = playTrapClip({
      prepare: async () => {},
      start() {
        if (!queue.start(first)) return false
        played.push(first.sound)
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
    expect(queue.hasNewWarning(first)).toBe(false)
    queue.observe({ ...cleared, speed: 13 })
    playback.yieldTo(() => queue.hasNewWarning(first), 220)
    jest.advanceTimersByTime(120)
    expect(played).toEqual([sound, 'upcoming'])
    expect(queue.peek()?.sound).toBe(sound === 'upcoming' ? 'cleared' : undefined)
  } finally {
    jest.useRealTimers()
  }
})

it('retries a warning whose preparation fails once, then lets the next cue proceed', async () => {
  const queue = createTrapPlaybackQueue()
  queue.observe(judgeTraps({ ...rider, meters: 301 }))
  const warning = queue.peek()!
  expect(warning.sound).toBe('upcoming')

  for (let attempt = 0; attempt < 2; attempt++) {
    const completed = new Promise<void>((resolve) => {
      playTrapClip({
        prepare: async () => { throw new Error('Player unavailable') },
        start: () => queue.start(warning),
        stop() {},
        onFinish: () => () => {},
      }, (result) => {
        if (result === 'preparation-failed') queue.preparationFailed(warning)
        resolve()
      }, 800)
    })
    await completed
    expect(queue.peek()?.sound).toBe(attempt === 0 ? 'upcoming' : 'cleared')
  }
})

it.each([0, 0.09])('resumes from %s seconds and leaves a completed clip out of the queue', async (position) => {
  const queue = createTrapPlaybackQueue()
  queue.observe({ ...rider, meters: 270 })
  const cue = queue.peek()!
  const seek = jest.fn()
  let finished = () => {}
  const play = () => playTrapClip({
    prepare: async () => { seek(cue.positionSeconds ?? 0) },
    start: () => queue.start(cue),
    stop: () => position,
    onFinish(listener) { finished = listener; return () => {} },
  }, () => {}, 800)

  const first = play()
  await Promise.resolve()
  const pausedAt = first.pause()
  expect(pausedAt).toBe(position)
  queue.resume(cue, pausedAt, 0.22)
  expect(queue.peek()).toBe(cue)

  const resumed = play()
  await Promise.resolve()
  expect(seek.mock.calls).toEqual([[0], [position]])
  finished()
  queue.resume(cue, resumed.pause(), 0.22)
  expect(queue.peek()).toBeUndefined()
})

it('keeps a paused warning across the warning boundary until its trap is judged', () => {
  const queue = createTrapPlaybackQueue()
  const fast = { ...rider, meters: 215, speed: 13 }
  const slow = { ...fast, speed: 2 }
  queue.observe(fast)
  const cue = queue.peek()!
  expect(queue.start(cue)).toBe(true)
  queue.resume(cue, undefined, 0.22)
  queue.resume(cue, 0.22, 0.22)
  expect(queue.peek()).toBeUndefined()

  queue.observe(slow)
  queue.resume(cue, 0.09, 0.22)
  expect(queue.peek()).toBeUndefined()
  queue.observe(fast)
  expect(queue.peek()).toMatchObject({ sound: 'upcoming', positionSeconds: 0.09 })

  expect(queue.start(cue)).toBe(true)
  queue.resume(cue, 0.12, 0.22)
  queue.observe(slow)
  expect(queue.peek()).toBeUndefined()
  queue.observe(fast)
  expect(queue.peek()).toMatchObject({ sound: 'upcoming', positionSeconds: 0.12 })

  queue.observe(judgeTraps({ ...rider, meters: 301 }))
  expect(queue.start(cue)).toBe(false)
  expect(queue.peek()).toMatchObject({ sound: 'upcoming', trapIndex: 1 })
})

it('keeps only the still-relevant outcome when returning to the foreground', () => {
  const queue = createTrapPlaybackQueue()
  const first = judgeTraps({ ...rider, meters: 301, seconds: 1 })
  queue.observe(first)
  const second = judgeTraps({ ...first, meters: 326, seconds: 2, speed: 8 })
  queue.observe(second)
  queue.discardStaleOutcomes()
  const current = queue.peek()!
  expect(current.sound).toBe('failed')
  expect(queue.start(current)).toBe(true)
  expect(queue.peek()).toBeUndefined()
})

it('drops an expired outcome without dropping the next approach', () => {
  const queue = createTrapPlaybackQueue()
  const first = judgeTraps({ ...rider, meters: 301, seconds: 1 })
  queue.observe(first)
  queue.observe({ ...first, meters: 315, seconds: 10 })
  queue.discardStaleOutcomes()
  const approach = queue.peek()!
  expect(approach.sound).toBe('upcoming')
  expect(queue.start(approach)).toBe(true)
  expect(queue.peek()).toBeUndefined()
})
