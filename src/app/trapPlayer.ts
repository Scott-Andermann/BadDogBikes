type Clip = {
  prepare: () => Promise<void>
  start: () => boolean
  stop: () => void
  onFinish: (listener: () => void) => () => void
}

/** Bounds both preparation and playback. A late native event cannot finish a cancelled clip. */
export function playTrapClip(clip: Clip, done: () => void, timeoutMs: number): () => void {
  let active = true
  let started = false
  const close = () => {
    active = false
    clearTimeout(timer)
    unsubscribe()
  }
  const finish = () => {
    if (!active) return
    close()
    done()
  }
  const unsubscribe = clip.onFinish(() => { if (started) finish() })
  const timer = setTimeout(() => {
    if (!active) return
    close()
    try { clip.stop() } finally { done() }
  }, timeoutMs)

  void clip.prepare().then(() => {
    if (!active) return
    started = true
    if (!clip.start()) finish()
  }).catch(finish)

  return () => {
    if (!active) return
    close()
    if (started) clip.stop()
  }
}
