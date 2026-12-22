// What a rider should hear about the Speed Traps: each warning and each result once, whichever lap it is on.
import { approach, type TrapRider } from './speedTraps'

/** `upcomingEasy` warns of a trap the rider is already slow enough for. */
export type TrapCue = 'upcoming' | 'upcomingEasy' | 'cleared' | 'failed'

/** One for each Ride. Call it with every new state; most give nothing. */
export function createTrapCues(): (s: TrapRider) => TrapCue[] {
  // Traps count on over the laps, so a new lap's traps are new here too.
  let warned = -1
  let judged = 0
  return (s) => {
    const cues: TrapCue[] = s.traps.results
      .slice(judged)
      .map((r) => (r.cleared ? 'cleared' : 'failed'))
    judged = s.traps.results.length
    // A rider who is down can't act on a warning yet.
    const next = s.traps.spill ? null : approach(s)
    if (next && s.traps.next > warned) {
      warned = s.traps.next
      cues.push(next === 'ready' ? 'upcomingEasy' : 'upcoming')
    }
    return cues
  }
}
