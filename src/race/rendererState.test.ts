import { nextRenderer, readyTimeoutMs, type Renderer } from './rendererState'

const loading: Renderer = { mode: 'loading', startedAt: 1_000 }

describe('race renderer state', () => {
  it('switches to Unity when it reports ready', () => {
    expect(nextRenderer(loading, { type: 'ready' }).mode).toBe('unity')
  })

  it('falls back to the 2D strip when Unity never reports ready', () => {
    expect(nextRenderer(loading, { type: 'tick', now: 1_000 + readyTimeoutMs - 1 }).mode).toBe('loading')
    expect(nextRenderer(loading, { type: 'tick', now: 1_000 + readyTimeoutMs + 1 })).toMatchObject({ mode: 'fallback', cause: 'timeout' })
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
