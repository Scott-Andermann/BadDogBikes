type Clip = {
  prepare: () => Promise<void>
  start: () => boolean
  stop: () => number | void
  onFinish: (listener: () => void) => () => void
}

type ClipResult = 'finished' | 'preparation-failed'

/** Bounds both preparation and playback. A late native event cannot finish a cancelled clip. */
export function playTrapClip(clip: Clip, done: (result: ClipResult) => void, timeoutMs: number) {
  let active = true
  let startedAt: number | undefined
  let yieldTimer: ReturnType<typeof setTimeout> | undefined
  const close = () => {
    active = false
    clearTimeout(timer)
    clearTimeout(yieldTimer)
    unsubscribe()
  }
  const finish = (result: ClipResult = 'finished') => {
    if (!active) return
    close()
    done(result)
  }
  const unsubscribe = clip.onFinish(() => { if (startedAt !== undefined) finish() })
  const stopAndFinish = () => {
    if (!active) return
    close()
    try { clip.stop() } finally { done('finished') }
  }
  let timer = setTimeout(() => finish('preparation-failed'), timeoutMs)

  void clip.prepare().then(() => {
    if (!active) return
    clearTimeout(timer)
    startedAt = performance.now()
    timer = setTimeout(stopAndFinish, timeoutMs)
    if (!clip.start()) finish()
  }, () => finish('preparation-failed')).catch(() => finish())

  return {
    pause() {
      if (!active) return
      close()
      if (startedAt !== undefined) return clip.stop()
    },
    yieldTo(isDue: () => boolean, clipLengthMs: number) {
      if (!active || yieldTimer !== undefined || !isDue()) return
      if (startedAt === undefined) {
        finish()
        return
      }
      const remaining = Math.max(0, clipLengthMs - (performance.now() - startedAt))
      yieldTimer = setTimeout(() => {
        yieldTimer = undefined
        if (isDue()) stopAndFinish()
      }, remaining)
    },
  }
}


/** Remove the native player from the set iOS can resume after a session interruption. */
export function retireTrapPlayer(player: {
  currentTime: number
  pause: () => void
  replace: (source: null) => void
  remove: () => void
}): number {
  player.pause()
  const position = player.currentTime
  player.replace(null)
  player.remove()
  return position
}
