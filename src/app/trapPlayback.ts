import { createTrapCueTracker, inTrapWarning, trapOutcome, type TrapRider, type TrapSound } from '../route/speedTraps'

type Cue = { sound: TrapSound; positionSeconds?: number; trapIndex: number }

export function createTrapPlaybackQueue() {
  const track = createTrapCueTracker()
  let pending: Cue[] = []
  let latestRider: TrapRider | undefined
  let nextOutcome = 0
  const failedOnce = new WeakSet<Cue>()
  let warningIndex: number | undefined
  const peek = () => pending.find((cue) =>
    cue.sound === 'upcoming' && cue.trapIndex === warningIndex,
  ) ?? pending.find((cue) => cue.sound !== 'upcoming')

  return {
    observe(rider: TrapRider) {
      latestRider = rider
      const nextTrap = rider.traps.next
      warningIndex = inTrapWarning(rider) ? nextTrap : undefined
      const approach = pending.findIndex((cue) =>
        cue.sound === 'upcoming' &&
        (cue.trapIndex < nextTrap || (cue.positionSeconds !== undefined && cue.trapIndex !== warningIndex)),
      )
      if (approach !== -1) pending.splice(approach, 1)
      for (const sound of track(rider)) {
        const trapIndex = sound === 'upcoming' ? nextTrap : rider.traps.results[nextOutcome++]!.index
        pending.push({ sound, trapIndex })
      }
    },
    discardStaleOutcomes() {
      const relevantIndex = latestRider && trapOutcome(latestRider)
        ? latestRider.traps.results.at(-1)?.index
        : undefined
      pending = pending.filter((cue) => cue.sound === 'upcoming' || cue.trapIndex === relevantIndex)
    },
    peek,
    hasNewWarning(current: Cue): boolean {
      const next = peek()
      return next?.sound === 'upcoming' && next !== current
    },
    resume(cue: Cue, position: number | void, duration: number) {
      if (typeof position !== 'number' || !Number.isFinite(position) ||
          position < (cue.positionSeconds ?? 0) || position >= duration) return
      if (cue.sound === 'upcoming' && cue.trapIndex !== warningIndex) return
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
