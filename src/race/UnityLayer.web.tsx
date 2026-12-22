import { createElement, useEffect, useRef, useState } from 'react'
import type { UnityLayerProps } from './UnityLayer.types'

/** The race's Unity WebGL build, served from /unity/ and embedded in an iframe. */
export function UnityLayer({ rect, onMessage, registerSend, onUnavailable }: UnityLayerProps) {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    registerSend((json) => frame.current?.contentWindow?.postMessage({ source: 'race-host', message: json }, window.location.origin))
    const receive = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return
      if (e.data?.source === 'race-unity' && typeof e.data.message === 'string') onMessage(e.data.message)
    }
    window.addEventListener('message', receive)
    // The dev server answers unknown paths with the app page, so look for the build's JSON marker.
    fetch('/unity/race.json')
      .then((r) => r.json())
      .then((m) => (m?.build === 'race' ? setAvailable(true) : onUnavailable()), onUnavailable)
    return () => { window.removeEventListener('message', receive); registerSend(null) }
  }, [registerSend, onMessage, onUnavailable])

  if (!available) return null
  const box = rect ?? { x: 0, y: 0, width: 1, height: 1 }
  return createElement('iframe', {
    ref: frame,
    src: '/unity/index.html',
    title: 'Race',
    tabIndex: -1,
    style: {
      position: 'fixed', left: box.x, top: box.y, width: box.width, height: box.height,
      border: 0, opacity: rect ? 1 : 0, pointerEvents: 'none', zIndex: 0, background: '#180F24',
    },
  })
}
