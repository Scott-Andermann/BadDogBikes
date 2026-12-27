import {
  canRetry,
  downloadStallMs,
  nextRenderer,
  readyTimeoutMs,
  startRenderer,
  type Renderer,
} from './rendererState'

const loading = startRenderer(1_000, false)
const web = startRenderer(1_000, true)

describe('race renderer state', () => {
  it('switches to Unity when it reports ready', () => {
    expect(nextRenderer(loading, { type: 'ready' }).mode).toBe('unity')
  })

  it('falls back to the 2D strip when Unity never reports ready', () => {
    expect(nextRenderer(loading, { type: 'tick', now: 1_000 + readyTimeoutMs - 1 }).mode).toBe(
      'loading',
    )
    expect(nextRenderer(loading, { type: 'tick', now: 1_000 + readyTimeoutMs + 1 })).toMatchObject({
      mode: 'fallback',
      cause: 'timeout',
    })
  })

  it('a mid-Ride Unity error falls back for good, even if Unity later says ready', () => {
    const running = nextRenderer(loading, { type: 'ready' })
    const failed = nextRenderer(running, { type: 'error' })
    expect(failed.mode).toBe('fallback')
    expect(nextRenderer(failed, { type: 'ready' }).mode).toBe('fallback')
  })

  it('falls back at once on a version mismatch, and keeps that as the reason', () => {
    const failed = nextRenderer(loading, { type: 'mismatch' })
    expect(failed).toMatchObject({ mode: 'fallback', cause: 'mismatch' })
    expect(nextRenderer(failed, { type: 'error' }).cause).toBe('mismatch')
  })

  it('falls back at once where Unity is unavailable', () => {
    expect(nextRenderer(loading, { type: 'unavailable' }).mode).toBe('fallback')
  })
})

describe('the web renderer loads 3D over a slow link', () => {
  const step = (r: Renderer, ...events: Parameters<typeof nextRenderer>[1][]) =>
    events.reduce(nextRenderer, r)

  it('keeps waiting past the phone limit while the download moves, then gives up when it stalls', () => {
    // 20 s of steady progress on a 10 Mbit/s link, first visit.
    const moving = step(
      web,
      { type: 'progress', value: 0.4, now: 15_000 },
      { type: 'tick', now: 16_000 },
    )
    expect(moving.mode).toBe('loading')
    expect(step(moving, { type: 'tick', now: 15_000 + downloadStallMs }).mode).toBe('loading')
    expect(step(moving, { type: 'tick', now: 15_000 + downloadStallMs + 1 })).toMatchObject({
      mode: 'fallback',
      cause: 'stalled',
    })
  })

  it('counts the stall from the last progress, and from the start if there is none', () => {
    expect(step(web, { type: 'tick', now: 1_000 + downloadStallMs + 1 })).toMatchObject({
      mode: 'fallback',
      cause: 'stalled',
    })
    expect(
      step(
        web,
        { type: 'progress', value: 0.1, now: 20_000 },
        { type: 'tick', now: 1_000 + downloadStallMs + 1 },
      ).mode,
    ).toBe('loading')
  })

  it('a repeated or lower value is not progress', () => {
    const at = step(web, { type: 'progress', value: 0.5, now: 5_000 })
    const again = step(
      at,
      { type: 'progress', value: 0.5, now: 30_000 },
      { type: 'progress', value: 0.2, now: 30_000 },
    )
    expect(step(again, { type: 'tick', now: 5_000 + downloadStallMs + 1 }).cause).toBe('stalled')
  })

  it('arriving bytes keep a download alive after its share has stopped rising', () => {
    const at = step(web, { type: 'progress', value: 0.99, bytes: 1_000, now: 5_000 })
    const more = step(at, { type: 'progress', value: 0.99, bytes: 2_000, now: 30_000 })
    expect(step(more, { type: 'tick', now: 30_000 + downloadStallMs }).mode).toBe('loading')
    expect(step(more, { type: 'tick', now: 30_000 + downloadStallMs + 1 }).cause).toBe('stalled')
  })

  it('a byte count that does not grow, or is not a count, is not arriving data', () => {
    const at = step(web, { type: 'progress', value: 0.5, bytes: 1_000, now: 5_000 })
    for (const bytes of [1_000, 500, -1, Number.NaN, Infinity, '2000' as unknown as number]) {
      const again = step(at, { type: 'progress', value: 0.5, bytes, now: 30_000 })
      expect(step(again, { type: 'tick', now: 5_000 + downloadStallMs + 1 }).cause).toBe('stalled')
    }
  })

  it('a download of unknown size keeps alive on its bytes and drops any share it had', () => {
    const at = step(
      web,
      { type: 'progress', value: 0, bytes: 100, now: 2_000 },
      { type: 'progress', value: null, bytes: 5_000_000, now: 25_000 },
    )
    expect(at.download).toMatchObject({ progress: null, bytes: 5_000_000 })
    expect(step(at, { type: 'tick', now: 25_000 + downloadStallMs }).mode).toBe('loading')
    const done = step(at, { type: 'progress', value: 1, bytes: 6_000_000, now: 40_000 })
    expect(step(done, { type: 'tick', now: 40_000 + readyTimeoutMs + 1 }).cause).toBe('timeout')
  })

  it('nothing after the download is complete restarts the 10 s Unity has to start', () => {
    const done = step(
      web,
      { type: 'progress', value: 1, bytes: 1_000, now: 40_000 },
      { type: 'progress', value: 1, bytes: 2_000, now: 48_000 },
    )
    expect(step(done, { type: 'tick', now: 40_000 + readyTimeoutMs + 1 }).cause).toBe('timeout')
  })

  it('gives Unity 10 s to start once the download is complete, however long the download took', () => {
    const done = step(
      web,
      { type: 'progress', value: 0.5, now: 20_000 },
      { type: 'progress', value: 1, now: 40_000 },
    )
    expect(step(done, { type: 'tick', now: 40_000 + readyTimeoutMs }).mode).toBe('loading')
    expect(step(done, { type: 'tick', now: 40_000 + readyTimeoutMs + 1 })).toMatchObject({
      mode: 'fallback',
      cause: 'timeout',
    })
    expect(step(done, { type: 'ready' }).mode).toBe('unity')
  })

  it('ignores progress that is not a number from 0 to 1, so it cannot keep the scene waiting', () => {
    const junk = [
      Number.NaN,
      Infinity,
      -Infinity,
      -0.1,
      1.5,
      '0.5' as unknown as number,
      null as unknown as number,
    ]
    for (const value of junk) {
      const r = step(web, { type: 'progress', value, now: 20_000 })
      expect(r).toEqual(web)
    }
  })

  it('progress after the scene is up or has failed changes nothing', () => {
    const up = step(web, { type: 'ready' })
    expect(step(up, { type: 'progress', value: 0.3, now: 2_000 })).toEqual(up)
    const failed = step(web, { type: 'error' })
    expect(step(failed, { type: 'progress', value: 0.3, now: 2_000 })).toEqual(failed)
  })

  it('names the reasons the page can tell apart, and shows nothing the frame wrote', () => {
    expect(step(web, { type: 'error', code: 'webgl2' }).cause).toBe('webgl2')
    expect(step(web, { type: 'error', code: 'files' }).cause).toBe('files')
    expect(step(web, { type: 'error', code: '<b>Out of memory at 0x1f</b>' }).cause).toBe('error')
    expect(step(web, { type: 'error' }).cause).toBe('error')
    // Phones keep today's single cause.
    expect(step(loading, { type: 'error', code: 'webgl2' }).cause).toBe('error')
  })

  it('a retry starts a new attempt: nothing of the old one is left, and late messages from the old frame are ignored', () => {
    const stalled = step(
      web,
      { type: 'progress', value: 0.7, now: 5_000 },
      { type: 'tick', now: 100_000 },
    )
    expect(canRetry(stalled)).toBe(true)
    const again = step(stalled, { type: 'retry', now: 100_000 })
    expect(again).toMatchObject({ mode: 'loading', startedAt: 100_000, attempt: 1 })
    expect(again.cause).toBeUndefined()
    expect(again.download).toEqual({ progress: null, movedAt: 100_000 })

    // The old frame (attempt 0) reports late: ready, progress, an error.
    expect(step(again, { type: 'ready', attempt: 0 })).toEqual(again)
    expect(step(again, { type: 'progress', value: 1, now: 100_500, attempt: 0 })).toEqual(again)
    expect(step(again, { type: 'error', attempt: 0 })).toEqual(again)
    // The new frame is heard.
    expect(step(again, { type: 'ready', attempt: 1 }).mode).toBe('unity')
    // A second failure can be retried again.
    const second = step(
      again,
      { type: 'tick', now: 100_000 + downloadStallMs + 1 },
      { type: 'retry', now: 200_000 },
    )
    expect(second).toMatchObject({ mode: 'loading', attempt: 2 })
  })

  it('retries only a failed scene with a cause worth retrying', () => {
    expect(canRetry(web)).toBe(false)
    expect(step(web, { type: 'retry', now: 2_000 })).toEqual(web)
    const up = step(web, { type: 'ready' })
    expect(step(up, { type: 'retry', now: 2_000 })).toEqual(up)
    // No 3D build is served: nothing to try again.
    const none = step(web, { type: 'unavailable' })
    expect(canRetry(none)).toBe(false)
    expect(step(none, { type: 'retry', now: 2_000 })).toEqual(none)
    // A mismatch or blocked files can be fixed while the page stays open.
    expect(canRetry(step(web, { type: 'mismatch' }))).toBe(true)
    expect(canRetry(step(web, { type: 'unavailable', blocked: true }))).toBe(true)
  })

  it('on a phone a failure is final, and progress does nothing', () => {
    const failed = step(loading, { type: 'tick', now: 1_000 + readyTimeoutMs + 1 })
    expect(failed).toMatchObject({ mode: 'fallback', cause: 'timeout' })
    expect(canRetry(failed)).toBe(false)
    expect(step(failed, { type: 'retry', now: 50_000 })).toEqual(failed)
    expect(step(loading, { type: 'progress', value: 0.5, now: 5_000 })).toEqual(loading)
  })
})
