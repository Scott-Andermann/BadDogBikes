import { createTrapCueTracker, type TrapRider, type TrapSound } from '../route/speedTraps'

type Cue = { sound: TrapSound; approachIndex?: number }

export function createTrapPlaybackQueue() {
  const track = createTrapCueTracker()
  const pending: Cue[] = []
  let nextTrap = 0

  const peek = () => {
    while (pending[0]?.approachIndex !== undefined && pending[0].approachIndex < nextTrap) {
      pending.shift()
    }
    return pending[0]
  }

  return {
    observe(rider: TrapRider) {
      nextTrap = rider.traps.next
      for (const sound of track(rider)) {
        pending.push(sound === 'upcoming' ? { sound, approachIndex: nextTrap } : { sound })
      }
      peek()
    },
    peek,
    start(cue: Cue): boolean {
      if (peek() !== cue) return false
      pending.shift()
      return true
    },
  }
}
