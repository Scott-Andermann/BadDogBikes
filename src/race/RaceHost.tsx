import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { decode, encode, type FrameMsg, type RigMsg } from './protocol'
import { nextRenderer, type Renderer } from './rendererState'
import { UnityLayer } from './UnityLayer'
import type { Rect } from './UnityLayer.types'

type RaceHost = {
  renderer: Renderer['mode']
  /** The race view reports where it is on screen, or null when it leaves. */
  setRect: (rect: Rect | null) => void
  send: (m: RigMsg | FrameMsg) => void
}

const Context = createContext<RaceHost>({ renderer: 'fallback', setRect: () => {}, send: () => {} })
export const useRaceHost = () => useContext(Context)

/** Owns the one Unity player for the app session, drawn behind the screens. */
export function RaceHostProvider({ children }: { children: ReactNode }) {
  const [renderer, setRenderer] = useState<Renderer>(() => ({ mode: 'loading', startedAt: Date.now() }))
  const [rect, setRect] = useState<Rect | null>(null)
  const post = useRef<((json: string) => void) | null>(null)
  const lastRig = useRef<string | null>(null)

  useEffect(() => {
    if (renderer.mode !== 'loading') return
    const id = setInterval(() => setRenderer((r) => nextRenderer(r, { type: 'tick', now: Date.now() })), 1_000)
    return () => clearInterval(id)
  }, [renderer.mode])

  const onMessage = useCallback((raw: string) => {
    const m = decode(raw)
    if (!m) return
    setRenderer((r) => nextRenderer(r, m.type === 'ready' ? { type: 'ready' } : { type: 'error' }))
    if (m.type === 'ready' && lastRig.current) post.current?.(lastRig.current)
  }, [])
  const onUnavailable = useCallback(() => setRenderer((r) => nextRenderer(r, { type: 'unavailable' })), [])
  const registerSend = useCallback((fn: ((json: string) => void) | null) => { post.current = fn }, [])

  const value = useMemo<RaceHost>(() => ({
    renderer: renderer.mode,
    setRect,
    send: (m) => {
      const json = encode(m)
      if (m.type === 'rig') lastRig.current = json
      post.current?.(json)
    },
  }), [renderer.mode])

  return (
    <Context.Provider value={value}>
      {renderer.mode !== 'fallback' && (
        <UnityLayer rect={renderer.mode === 'unity' ? rect : null} onMessage={onMessage} registerSend={registerSend} onUnavailable={onUnavailable} />
      )}
      {children}
    </Context.Provider>
  )
}
