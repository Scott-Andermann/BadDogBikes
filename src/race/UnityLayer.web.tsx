import { createElement, useEffect, useRef, useState } from 'react'
import type { UnityLayerProps } from './UnityLayer.types'

/** The race's Unity WebGL build, served from /unity/ and embedded in an iframe. */
export function UnityLayer(props: UnityLayerProps) {
  // A new attempt is a new frame: nothing of the old one (its page, its queue, its listener) carries over.
  return createElement(Frame, { key: props.attempt, ...props })
}

function Frame({
  rect,
  attempt,
  onMessage,
  onProgress,
  registerSend,
  onUnavailable,
}: UnityLayerProps) {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [available, setAvailable] = useState(false)
  // A new address for every load: a wrong copy of the frame's page in the browser's cache would outlast any retry.
  const [src] = useState(() => `/unity/index.html?load=${Date.now()}`)

  useEffect(() => {
    let live = true
    registerSend((json) =>
      frame.current?.contentWindow?.postMessage(
        { source: 'race-host', message: json },
        window.location.origin,
      ),
    )
    const receive = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return
      if (e.data?.source !== 'race-unity') return
      if (typeof e.data.message === 'string') onMessage(e.data.message, attempt)
      else if (typeof e.data.progress === 'number' || e.data.progress === null)
        onProgress(e.data.progress, e.data.bytes, attempt)
    }
    window.addEventListener('message', receive)
    // The dev server answers unknown paths with the app page, so look for the build's JSON marker. A request that
    // fails outright, or is refused, means the files are there but cannot be fetched.
    fetch('/unity/race.json', { cache: 'no-cache' }).then(
      async (r) => {
        if (!live) return
        if (!r.ok) return onUnavailable(r.status !== 404, attempt)
        const marker = await r.json().catch(() => null)
        if (!live) return
        if (marker?.build === 'race') setAvailable(true)
        else onUnavailable(false, attempt)
      },
      () => live && onUnavailable(true, attempt),
    )
    return () => {
      live = false
      window.removeEventListener('message', receive)
      registerSend(null)
    }
  }, [attempt, registerSend, onMessage, onProgress, onUnavailable])

  if (!available) return null
  const box = rect ?? { x: 0, y: 0, width: 1, height: 1 }
  return createElement('iframe', {
    ref: frame,
    src,
    title: 'Race',
    tabIndex: -1,
    style: {
      position: 'fixed',
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      border: 0,
      opacity: rect ? 1 : 0,
      pointerEvents: 'none',
      zIndex: 0,
      background: '#180F24',
    },
  })
}
