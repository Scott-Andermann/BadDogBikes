// Which renderer the race uses. A Unity failure is final for the app session: Unity cannot be
// restarted reliably in the same process (iOS), so the Ride carries on with the 2D strip.

export type Renderer = { mode: 'loading' | 'unity' | 'fallback'; startedAt: number }
export type RendererEvent = { type: 'ready' } | { type: 'error' } | { type: 'tick'; now: number } | { type: 'unavailable' }

export const readyTimeoutMs = 10_000

export function nextRenderer(r: Renderer, e: RendererEvent): Renderer {
  if (r.mode === 'fallback') return r
  switch (e.type) {
    case 'ready': return { ...r, mode: 'unity' }
    case 'error':
    case 'unavailable': return { ...r, mode: 'fallback' }
    case 'tick': return r.mode === 'loading' && e.now - r.startedAt > readyTimeoutMs ? { ...r, mode: 'fallback' } : r
  }
}
