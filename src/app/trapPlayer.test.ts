import { playTrapClip, retireTrapPlayer } from './trapPlayer'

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
    expect(done).toHaveBeenCalledWith('preparation-failed')
  } finally {
    jest.useRealTimers()
  }
})

it('yields a stalled result after its normal clip length when a warning is due', async () => {
  jest.useFakeTimers()
  try {
    const stop = jest.fn()
    const done = jest.fn()
    const playback = playTrapClip({
      prepare: async () => {},
      start: () => true,
      stop,
      onFinish: () => jest.fn(),
    }, done, 800)
    await Promise.resolve()
    playback.yieldTo(() => true, 220)
    jest.advanceTimersByTime(219)
    expect(done).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})

it('gives playback a fresh deadline after slow preparation', async () => {
  jest.useFakeTimers()
  try {
    let prepared!: () => void
    let finished = () => {}
    const start = jest.fn(() => true)
    const stop = jest.fn()
    const done = jest.fn()
    playTrapClip({
      prepare: () => new Promise<void>((resolve) => { prepared = resolve }),
      start,
      stop,
      onFinish(listener) { finished = listener; return jest.fn() },
    }, done, 600)

    jest.advanceTimersByTime(590)
    prepared()
    await Promise.resolve()
    expect(start).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(220)
    expect(stop).not.toHaveBeenCalled()
    expect(done).not.toHaveBeenCalled()
    finished()
    expect(done).toHaveBeenCalledWith('finished')
    jest.advanceTimersByTime(600)
    expect(done).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})

it('unregisters an interrupted native player before advancing after a playback timeout', async () => {
  jest.useFakeTimers()
  try {
    const calls: string[] = []
    const player = {
      currentTime: 0.09,
      pause: () => { calls.push('pause') },
      replace: (source: null) => { calls.push(`replace:${source}`) },
      remove: () => { calls.push('remove') },
    }
    playTrapClip({
      prepare: async () => {},
      start: () => true,
      stop: () => retireTrapPlayer(player),
      onFinish: () => () => {},
    }, () => { calls.push('next') }, 600)

    await Promise.resolve()
    jest.advanceTimersByTime(600)
    expect(calls).toEqual(['pause', 'replace:null', 'remove', 'next'])
  } finally {
    jest.useRealTimers()
  }
})
