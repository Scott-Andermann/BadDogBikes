import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Platform } from 'react-native'
import { decode, encode, type ToUnity } from './protocol'
import type { FrameWindow } from './raceMeter'
import {
  canRetry,
  nextRenderer,
  startRenderer,
  type FallbackCause,
  type Renderer,
} from './rendererState'
import { UnityLayer } from './UnityLayer'
import type { Rect } from './UnityLayer.types'

type RaceHost = {
  renderer: Renderer['mode']
  /** Why the app is in 2D; unset while Unity is running or loading. */
  fallbackCause?: FallbackCause
  /** Web only: the 3D download while it runs. `share`, from 0 to 1, is null while the total is unknown. `done` means Unity is starting. */
  loading?: { share: number | null; bytes: number; done: boolean }
  /** Loads the 3D scene again. Set only where that can work: a failed web scene. */
  retry?: () => void
  /** The race view reports where it is on screen, or null when it leaves. */
  setRect: (rect: Rect | null) => void
  /** Returns the size of the message, for the Race test mode. */
  send: (m: ToUnity) => number
  /** Hears Unity's frame times after a rig message that asks for them. */
  onPerf: (hear: ((w: FrameWindow) => void) | null) => void
}

const Context = createContext<RaceHost>({
  renderer: 'fallback',
  setRect: () => {},
  send: () => 0,
  onPerf: () => {},
})
export const useRaceHost = () => useContext(Context)

/** Owns the one Unity player for the app session, drawn behind the screens. */
export function RaceHostProvider({ children }: { children: ReactNode }) {
  const [renderer, setRenderer] = useState<Renderer>(() =>
    startRenderer(Date.now(), Platform.OS === 'web'),
  )
  const [rect, setRect] = useState<Rect | null>(null)
  const post = useRef<((json: string) => void) | null>(null)
  // What Unity should be showing: a race Rig or the menu stage. Replayed if Unity becomes ready after it was sent.
  const lastScene = useRef<string | null>(null)
  const hearPerf = useRef<((w: FrameWindow) => void) | null>(null)
  const attemptNow = useRef(renderer.attempt)
  attemptNow.current = renderer.attempt

  useEffect(() => {
    if (renderer.mode !== 'loading') return
    const id = setInterval(
      () => setRenderer((r) => nextRenderer(r, { type: 'tick', now: Date.now() })),
      1_000,
    )
    return () => clearInterval(id)
  }, [renderer.mode])

  const onMessage = useCallback((raw: string, attempt: number) => {
    const m = decode(raw)
    if (!m) return
    // A frame that a retry replaced is not heard, whatever it says. The reducer checks the other messages the same way.
    if (m.type === 'perf') {
      if (attempt === attemptNow.current) hearPerf.current?.(m)
      return
    }
    // On the web the frame's error text is only a short code for the app to word itself; it is never shown.
    setRenderer((r) =>
      nextRenderer(
        r,
        m.type === 'error'
          ? { type: 'error', code: m.message, attempt }
          : { type: m.type, attempt },
      ),
    )
    if (m.type === 'ready' && lastScene.current) post.current?.(lastScene.current)
  }, [])
  const onProgress = useCallback(
    (value: number | null, bytes: number | undefined, attempt: number) =>
      setRenderer((r) =>
        nextRenderer(r, { type: 'progress', value, bytes, now: Date.now(), attempt }),
      ),
    [],
  )
  const onUnavailable = useCallback(
    (blocked: boolean, attempt: number) =>
      setRenderer((r) => nextRenderer(r, { type: 'unavailable', blocked, attempt })),
    [],
  )
  const retry = useCallback(
    () => setRenderer((r) => nextRenderer(r, { type: 'retry', now: Date.now() })),
    [],
  )
  const registerSend = useCallback((fn: ((json: string) => void) | null) => {
    post.current = fn
  }, [])

  const value = useMemo<RaceHost>(
    () => ({
      renderer: renderer.mode,
      fallbackCause: renderer.cause,
      loading:
        renderer.mode === 'loading' &&
        (renderer.download?.progress != null || renderer.download?.bytes)
          ? {
              share: renderer.download.progress,
              bytes: renderer.download.bytes ?? 0,
              done: renderer.download.doneAt !== undefined,
            }
          : undefined,
      retry: canRetry(renderer) ? retry : undefined,
      setRect,
      send: (m) => {
        const json = encode(m)
        if (m.type !== 'frame') lastScene.current = json
        post.current?.(json)
        return json.length
      },
      onPerf: (hear) => {
        hearPerf.current = hear
      },
    }),
    [renderer, retry],
  )

  return (
    <Context.Provider value={value}>
      {renderer.mode !== 'fallback' && (
        <UnityLayer
          rect={renderer.mode === 'unity' ? rect : null}
          attempt={renderer.attempt}
          onMessage={onMessage}
          onProgress={onProgress}
          registerSend={registerSend}
          onUnavailable={onUnavailable}
        />
      )}
      {children}
    </Context.Provider>
  )
}
