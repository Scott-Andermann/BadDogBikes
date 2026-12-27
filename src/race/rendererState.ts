// Which renderer the race uses. On a phone a Unity failure is final for the app session: Unity cannot be
// restarted reliably in the same process (iOS), so the Ride carries on with the 2D strip. On the web the
// scene lives in an iframe, so it can be loaded again, and a slow download is told apart from a dead one.

/**
 * `mismatch`: Unity speaks another version of protocol.ts than this app code.
 * `unavailable`: no 3D build is served here, which a web demo may mean to be.
 * Web only: `stalled` (the download stopped moving), `files` (the 3D files could not be loaded) and
 * `webgl2` (the browser has no WebGL 2).
 */
export type FallbackCause =
  'mismatch' | 'error' | 'timeout' | 'unavailable' | 'stalled' | 'files' | 'webgl2'

/** The download of the web build. `progress` is null until the frame has said anything, and while the total is unknown. */
export type Download = { progress: number | null; bytes?: number; movedAt: number; doneAt?: number }
export type Renderer = {
  mode: 'loading' | 'unity' | 'fallback'
  startedAt: number
  cause?: FallbackCause
  /** Which load this is. A retry starts a new one, so a late message from an earlier one can be told apart. */
  attempt: number
  /** Set on the web only; a phone has one limit from the start. */
  download?: Download
}

/** What a frame says carries the attempt it belongs to. */
type FromFrame = { attempt?: number }
export type RendererEvent =
  | ({ type: 'ready' } & FromFrame)
  | ({ type: 'error'; code?: string } & FromFrame)
  | ({ type: 'mismatch' } & FromFrame)
  | ({ type: 'unavailable'; blocked?: boolean } & FromFrame)
  | ({ type: 'progress'; value: number | null; bytes?: number; now: number } & FromFrame)
  | { type: 'tick'; now: number }
  | { type: 'retry'; now: number }

export const readyTimeoutMs = 10_000
/** The web gives up on a download that has not moved for this long. */
export const downloadStallMs = 30_000

export const startRenderer = (now: number, web: boolean): Renderer => ({
  mode: 'loading',
  startedAt: now,
  attempt: 0,
  ...(web && { download: { progress: null, movedAt: now } }),
})

/** Only these two codes from the frame name a cause; anything else it writes is not used or shown. */
const webCause = (code: string | undefined): FallbackCause =>
  code === 'webgl2' || code === 'files' ? code : 'error'

/** A failed web scene can be loaded again, unless there is no 3D build to load. */
export const canRetry = (r: Renderer) =>
  r.mode === 'fallback' && r.download !== undefined && r.cause !== 'unavailable'

export function nextRenderer(r: Renderer, e: RendererEvent): Renderer {
  if (e.type === 'retry') {
    return canRetry(r) ? { ...startRenderer(e.now, true), attempt: r.attempt + 1 } : r
  }
  if (r.mode === 'fallback') return r
  if ('attempt' in e && e.attempt !== undefined && e.attempt !== r.attempt) return r
  switch (e.type) {
    case 'ready':
      return { ...r, mode: 'unity' }
    case 'error':
      return { ...r, mode: 'fallback', cause: r.download ? webCause(e.code) : 'error' }
    case 'mismatch':
      return { ...r, mode: 'fallback', cause: 'mismatch' }
    case 'unavailable':
      return { ...r, mode: 'fallback', cause: e.blocked && r.download ? 'files' : 'unavailable' }
    case 'progress': {
      const { download } = r
      if (!download || r.mode !== 'loading' || download.doneAt !== undefined) return r
      // The frame is only trusted for a number from 0 to 1, or null when it does not know the total.
      if (
        e.value !== null &&
        (typeof e.value !== 'number' || !Number.isFinite(e.value) || e.value < 0 || e.value > 1)
      )
        return r
      // The share is Unity's estimate and can stop rising while data still arrives, so arriving bytes count too.
      const further =
        e.value !== null && (download.progress === null || e.value > download.progress)
      const more =
        typeof e.bytes === 'number' && Number.isFinite(e.bytes) && e.bytes > (download.bytes ?? 0)
      if (!further && !more) return r
      const progress = e.value === null ? null : further ? e.value : download.progress
      const bytes = more ? e.bytes : download.bytes
      return {
        ...r,
        download: { progress, bytes, movedAt: e.now, ...(e.value === 1 && { doneAt: e.now }) },
      }
    }
    case 'tick': {
      if (r.mode !== 'loading') return r
      const { download } = r
      if (!download)
        return e.now - r.startedAt > readyTimeoutMs
          ? { ...r, mode: 'fallback', cause: 'timeout' }
          : r
      if (download.doneAt !== undefined)
        return e.now - download.doneAt > readyTimeoutMs
          ? { ...r, mode: 'fallback', cause: 'timeout' }
          : r
      return e.now - download.movedAt > downloadStallMs
        ? { ...r, mode: 'fallback', cause: 'stalled' }
        : r
    }
  }
}
