import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { decode, encode, type ToUnity } from './protocol'
import type { FrameWindow } from './raceMeter'
import { nextRenderer, type FallbackCause, type Renderer } from './rendererState'
import { UnityLayer } from './UnityLayer'
import type { Rect } from './UnityLayer.types'

type RaceHost = {
  renderer: Renderer['mode']
  /** Why the app is in 2D; unset while Unity is running or loading. */
  fallbackCause?: FallbackCause
  /** The race view reports where it is on screen, or null when it leaves. */
  setRect: (rect: Rect | null) => void
  /** Returns the size of the message, for the Race test mode. */
  send: (m: ToUnity) => number
  /** Hears Unity's frame times after a rig message that asks for them. */
  onPerf: (hear: ((w: FrameWindow) => void) | null) => void
}

const Context = createContext<RaceHost>({ renderer: 'fallback', setRect: () => {}, send: () => 0, onPerf: () => {} })
export const useRaceHost = () => useContext(Context)

/** Owns the one Unity player for the app session, drawn behind the screens. */
export function RaceHostProvider({ children }: { children: ReactNode }) {
  const [renderer, setRenderer] = useState<Renderer>(() => ({ mode: 'loading', startedAt: Date.now() }))
  const [rect, setRect] = useState<Rect | null>(null)
  const post = useRef<((json: string) => void) | null>(null)
  // What Unity should be showing: a race Rig or the menu stage. Replayed if Unity becomes ready after it was sent.
  const lastScene = useRef<string | null>(null)
  const hearPerf = useRef<((w: FrameWindow) => void) | null>(null)

  useEffect(() => {
    if (renderer.mode !== 'loading') return
    const id = setInterval(() => setRenderer((r) => nextRenderer(r, { type: 'tick', now: Date.now() })), 1_000)
    return () => clearInterval(id)
  }, [renderer.mode])

  const onMessage = useCallback((raw: string) => {
    const m = decode(raw)
    if (!m) return
    if (m.type === 'perf') { hearPerf.current?.(m); return }
    setRenderer((r) => nextRenderer(r, { type: m.type }))
    if (m.type === 'ready' && lastScene.current) post.current?.(lastScene.current)
  }, [])
  const onUnavailable = useCallback(() => setRenderer((r) => nextRenderer(r, { type: 'unavailable' })), [])
  const registerSend = useCallback((fn: ((json: string) => void) | null) => { post.current = fn }, [])

  const value = useMemo<RaceHost>(() => ({
    renderer: renderer.mode,
    fallbackCause: renderer.cause,
    setRect,
    send: (m) => {
      const json = encode(m)
      if (m.type !== 'frame') lastScene.current = json
      post.current?.(json)
      return json.length
    },
    onPerf: (hear) => { hearPerf.current = hear },
  }), [renderer.mode, renderer.cause])

  return (
    <Context.Provider value={value}>
      {renderer.mode !== 'fallback' && (
        <UnityLayer rect={renderer.mode === 'unity' ? rect : null} onMessage={onMessage} registerSend={registerSend} onUnavailable={onUnavailable} />
      )}
      {children}
    </Context.Provider>
  )
}
