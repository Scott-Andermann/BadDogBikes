// The laps of one solo Route Ride: saves the best, and in a Time Trial says where the ghost is. It only reads the Ride.
import { createLapRecorder, ghostGap, ghostMeters, type GhostLap } from './ghost'
import type { RouteState } from './routeSim'

type Store = {
  best: () => GhostLap | null
  offer: (lap: GhostLap) => unknown
  countAttempt: () => unknown
}

/** `meters` is on the same scale as the rider's, or null once the ghost has finished its lap. */
export type GhostView = { meters: number | null; gap: number }

export function createLapChase(store: Store, timeTrial: boolean) {
  const recorder = createLapRecorder()
  /** The ghost for the lap being ridden, fixed at its start so a save can't move it mid-lap. */
  let chased: GhostLap | null = null
  let counted = false

  return {
    step(previous: RouteState, next: RouteState): void {
      const before = recorder.lineAt()
      const lap = recorder.step(previous, next)
      if (lap) store.offer(lap)
      if (recorder.lineAt() === before) return
      chased = store.best()
      if (timeTrial && !counted) store.countAttempt()
      counted = true
    },

    view(s: RouteState): GhostView | null {
      const startedAt = recorder.lineAt()
      if (!timeTrial || !chased || startedAt === null || s.finished) return null
      const length = s.layout.lengthMeters
      const line = Math.floor(s.meters / length) * length
      const elapsed = s.seconds - startedAt
      const along = ghostMeters(chased, elapsed)
      return {
        meters: along === null ? null : line + along,
        gap: ghostGap(chased, s.meters - line, elapsed),
      }
    },
  }
}
