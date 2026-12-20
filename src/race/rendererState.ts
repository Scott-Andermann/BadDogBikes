// Which renderer the race uses. A Unity failure is final for the app session: Unity cannot be
// restarted reliably in the same process (iOS), so the Ride carries on with the 2D strip.

/** `mismatch`: Unity speaks another version of protocol.ts than this app code. */
export type FallbackCause = 'mismatch' | 'error' | 'timeout' | 'unavailable'
export type Renderer = { mode: 'loading' | 'unity' | 'fallback'; startedAt: number; cause?: FallbackCause }
export type RendererEvent = { type: 'ready' } | { type: 'error' } | { type: 'mismatch' } | { type: 'tick'; now: number } | { type: 'unavailable' }

export const readyTimeoutMs = 10_000

export function nextRenderer(r: Renderer, e: RendererEvent): Renderer {
  if (r.mode === 'fallback') return r
  switch (e.type) {
    case 'ready': return { ...r, mode: 'unity' }
    case 'error':
    case 'mismatch':
    case 'unavailable': return { ...r, mode: 'fallback', cause: e.type }
    case 'tick': return r.mode === 'loading' && e.now - r.startedAt > readyTimeoutMs ? { ...r, mode: 'fallback', cause: 'timeout' } : r
  }
}
