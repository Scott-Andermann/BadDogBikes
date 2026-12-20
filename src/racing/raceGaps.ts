// Time gaps for the leaderboard. Meters over speed would jump with every surge and blow up
// for a stopped rider, so a gap is how long ago the front of the Race passed the same spot,
// plus any Time Penalties.
import { penaltySeconds } from '../route/speedTraps'
import { standings, type Racer, type RaceState } from './raceSim'

export function createRaceGaps() {
  const front: { t: number; meters: number }[] = []
  return {
    /** Call once per sim step. */
    record(r: RaceState): void {
      const meters = Math.max(...r.racers.map((x) => x.meters))
      const last = front[front.length - 1]
      if (!last || meters > last.meters) front.push({ t: r.t, meters })
    },
    /** Seconds behind the leader for each Racer, in standings order. Time Penalties count. */
    behind(r: RaceState): number[] {
      const firstAcross = Math.min(...r.racers.map((x) => x.finishedAt ?? Infinity))
      const behindFront = (x: Racer): number => {
        if (x.finishedAt !== null) return x.finishedAt - firstAcross
        let i = front.length - 1
        while (i > 0 && front[i - 1]!.meters >= x.meters) i--
        return Math.max(0, r.t - (front[i]?.t ?? r.t))
      }
      const lost = standings(r).map((x) => behindFront(x) + penaltySeconds(x))
      return lost.map((seconds) => Math.max(0, seconds - lost[0]!))
    },
  }
}
