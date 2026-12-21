import { playTrapClip } from './trapPlayer'

it('stops a player that never reports completion and releases playback for the next cue', async () => {
  jest.useFakeTimers()
  try {
    const stop = jest.fn()
    const done = jest.fn()
    const unsubscribe = jest.fn()
    const start = jest.fn(() => true)
    let finished = () => {}
    playTrapClip({
      prepare: async () => {},
      start,
      stop,
      onFinish(listener) { finished = listener; return unsubscribe },
    }, done, 600)
    await Promise.resolve()
    expect(start).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(600)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenCalledTimes(1)
    finished()
    expect(done).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})

it('does not start a clip whose preparation finishes after the timeout', async () => {
  jest.useFakeTimers()
  try {
    let prepared!: () => void
    const start = jest.fn(() => true)
    const done = jest.fn()
    playTrapClip({
      prepare: () => new Promise<void>((resolve) => { prepared = resolve }),
      start,
      stop: jest.fn(),
      onFinish: () => jest.fn(),
    }, done, 600)
    jest.advanceTimersByTime(600)
    prepared()
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()
    expect(done).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})
