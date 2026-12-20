// Time gaps for the leaderboard. Meters over speed would jump with every surge and blow up
// for a stopped rider, so a gap is how long ago the front of the Race passed the same spot.
import { standings, type RaceState } from './raceSim'

export function createRaceGaps() {
  const front: { t: number; meters: number }[] = []
  return {
    /** Call once per sim step. */
    record(r: RaceState): void {
      const meters = Math.max(...r.racers.map((x) => x.meters))
      const last = front[front.length - 1]
      if (!last || meters > last.meters) front.push({ t: r.t, meters })
    },
    /** Seconds behind the leader for each Racer, in standings order. */
    behind(r: RaceState): number[] {
      const order = standings(r)
      const leader = order[0]!
      return order.map((x) => {
        if (x === leader) return 0
        if (x.finishedAt !== null) return x.finishedAt - leader.finishedAt!
        let i = front.length - 1
        while (i > 0 && front[i - 1]!.meters >= x.meters) i--
        return Math.max(0, r.t - (front[i]?.t ?? r.t))
      })
    },
  }
}
