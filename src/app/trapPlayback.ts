import { createTrapCueTracker, inTrapWarning, type TrapRider, type TrapSound } from '../route/speedTraps'

type Cue = { sound: TrapSound; approachIndex?: number }

export function createTrapPlaybackQueue() {
  const track = createTrapCueTracker()
  const pending: Cue[] = []
  const failedOnce = new WeakSet<Cue>()
  let warningIndex: number | undefined
  const peek = () => pending.find((cue) =>
    cue.approachIndex !== undefined && cue.approachIndex === warningIndex,
  ) ?? pending.find((cue) => cue.approachIndex === undefined)

  return {
    observe(rider: TrapRider) {
      const nextTrap = rider.traps.next
      warningIndex = inTrapWarning(rider) ? nextTrap : undefined
      const approach = pending.findIndex((cue) =>
        cue.approachIndex !== undefined && cue.approachIndex < nextTrap,
      )
      if (approach !== -1) pending.splice(approach, 1)
      for (const sound of track(rider)) {
        pending.push(sound === 'upcoming' ? { sound, approachIndex: nextTrap } : { sound })
      }
    },
    peek,
    hasNewWarning(current: Cue): boolean {
      const next = peek()
      return next?.sound === 'upcoming' && next !== current
    },
    preparationFailed(cue: Cue) {
      const index = pending.indexOf(cue)
      if (index === -1) return
      if (failedOnce.has(cue)) pending.splice(index, 1)
      else failedOnce.add(cue)
    },
    start(cue: Cue): boolean {
      if (peek() !== cue) return false
      pending.splice(pending.indexOf(cue), 1)
      return true
    },
  }
}
