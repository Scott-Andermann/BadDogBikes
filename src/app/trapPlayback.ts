import { createTrapCueTracker, inTrapWarning, type TrapRider, type TrapSound } from '../route/speedTraps'

type Cue = { sound: TrapSound; positionSeconds: number; approachIndex?: number }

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
        cue.approachIndex !== undefined &&
        (cue.approachIndex < nextTrap || (cue.positionSeconds > 0 && cue.approachIndex !== warningIndex)),
      )
      if (approach !== -1) pending.splice(approach, 1)
      for (const sound of track(rider)) {
        pending.push(sound === 'upcoming' ? { sound, positionSeconds: 0, approachIndex: nextTrap } : { sound, positionSeconds: 0 })
      }
    },
    peek,
    hasNewWarning(current: Cue): boolean {
      const next = peek()
      return next?.sound === 'upcoming' && next !== current
    },
    resume(cue: Cue, position: number | void, duration: number) {
      if (typeof position !== 'number' || !Number.isFinite(position) ||
          position <= 0 || position < cue.positionSeconds || position >= duration) return
      if (cue.approachIndex !== undefined && cue.approachIndex !== warningIndex) return
      if (pending.includes(cue)) return
      cue.positionSeconds = position
      pending.unshift(cue)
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
