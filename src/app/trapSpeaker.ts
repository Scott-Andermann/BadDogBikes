// Decides when each Speed Trap sound plays. It keeps no backlog: what isn't heard at its moment is never played later.
import type { TrapRider } from '../route/speedTraps'
import { createTrapCues, type TrapCue } from '../route/trapCues'

/** Room for one sound to be heard before the next. The longest lasts 0.5 s. */
const turnMs = 550

export function createTrapSpeaker(play: (cue: TrapCue) => void) {
  // It listens while closed too, so opening it doesn't bring back a warning from before.
  const cues = createTrapCues()
  let isOpen = true
  let freeAt = 0
  let waiting: ReturnType<typeof setTimeout>[] = []

  return {
    hear(rider: TrapRider) {
      for (const cue of cues(rider)) {
        if (!isOpen) continue
        const wait = freeAt - Date.now()
        freeAt = Math.max(freeAt, Date.now()) + turnMs
        if (wait <= 0) play(cue)
        else waiting.push(setTimeout(() => play(cue), wait))
      }
    },
    /** Closed while muted, paused or in the background. */
    open(open: boolean) {
      if (isOpen === open) return
      isOpen = open
      waiting.forEach(clearTimeout)
      waiting = []
      freeAt = 0
    },
  }
}
