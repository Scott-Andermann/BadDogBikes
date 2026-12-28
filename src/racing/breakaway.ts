// Who is in a breakaway, and who in it has worked. Pure, like the Race that uses it.
import { drafting } from './physics'
import type { Racer } from './raceSim'

export type Deal = { state: 'working' | 'refusing' | 'done'; at: number }

export const breakawayTuning = {
  clear: 25,
  turnSeconds: 5,
  /** Seconds a partner has to take its turn after the rider's latest one. */
  answerSeconds: 15,
  /** Easier than this share of the rider's FTP at the head is coasting, and no turn. */
  turnEffort: 0.7,
  /** Down a slope steeper than this, coasting at the head still counts. */
  coastingSlope: -0.02,
  /** A partnership that re-forms within this many seconds carries on where it left off. */
  rejoinSeconds: 10,
} as const

/** The groups on the road, leading group first and each head first. Finished, spilled and aside riders are in none. */
export function roadGroups(racers: Racer[]): Racer[][] {
  const road = racers
    .filter((x) => x.finishedAt === null && !x.traps.spill && !x.aside)
    .sort((a, b) => b.meters - a.meters)
  const groups: Racer[][] = []
  let start = 0
  for (let i = 1; i <= road.length; i++) {
    if (i < road.length && road[i - 1]!.meters - road[i]!.meters <= drafting.reach) continue
    groups.push(road.slice(start, i))
    start = i
  }
  return groups
}

/** The breakaway as it stands at `t`, with the head's turn counted. `slopeAt` is the road under a rider. */
export function markBreakaway(
  racers: Racer[],
  t: number,
  slopeAt: (rider: Racer) => number = () => 0,
): Racer[] {
  const [lead = [], ...rest] = roadGroups(racers)
  const next = rest[0]
  const racing = racers.filter((x) => x.finishedAt === null).length
  const away =
    lead.length <= racing / 2 &&
    (lead.some((x) => x.inBreakaway) ||
      (next !== undefined &&
        lead[lead.length - 1]!.meters - next[0]!.meters >= breakawayTuning.clear))
  // Behind a breakaway, every group is chasing it, with turns of its own.
  const chasing = away ? rest.filter((g) => g.length > 1) : []
  return racers.map((x) => {
    const inBreakaway = away && lead.includes(x)
    const group = chasing.find((g) => g.includes(x))
    const paired = inBreakaway && lead.length > 1
    // What the pair had is put by when it splits, and picked up again if it is quick to re-form.
    const apart =
      x.paired && !paired ? { since: t, deal: x.deal, pulls: x.pulls, turnAt: x.turnAt } : x.apart
    const back =
      paired && !x.paired && apart && t - apart.since <= breakawayTuning.rejoinSeconds
        ? apart
        : null
    const head = group ? x === group[0] : inBreakaway && x === lead[0]
    const headSince = head ? (x.headSince ?? t) : null
    const pedaling =
      x.effort >= breakawayTuning.turnEffort || slopeAt(x) < breakawayTuning.coastingSlope
    // In a chase an NPC has a turn only while working, so easing along is never one.
    const working = head && (group && x.style ? x.move.kind === 'work' : pedaling)
    const workSince = working ? (x.workSince ?? t) : null
    const turned = workSince !== null && t - workSince >= breakawayTuning.turnSeconds
    // It goes back to work too: what it did while dropped would read as giving up. A sprint is for itself.
    const resumes = back?.deal && back.deal.state !== 'done' && x.move.kind !== 'sprint'
    return {
      ...x,
      move: resumes ? { ...x.move, inBreak: true, least: t } : x.move,
      inBreakaway,
      paired,
      apart: paired ? null : apart,
      headSince,
      workSince,
      turnAt: turned ? t : back ? back.turnAt : inBreakaway && !x.inBreakaway ? t : x.turnAt,
      deal: paired ? (back ? back.deal : x.deal) : null,
      pulls: back ? back.pulls : paired || (group && !x.inBreakaway) ? x.pulls : [],
    }
  })
}

/** The rest of a rider's group, head first, whether or not it is a breakaway. */
export function partnersOf(racers: Racer[], self: Racer): Racer[] {
  const group = roadGroups(racers).find((g) => g.includes(self))
  return group ? group.filter((x) => x !== self) : []
}

/**
 * Whether some partner still racing has had no turn since the rider's `unanswered`th-last one. Nobody is
 * judged while there is still time to answer the latest turn, unless the rider has already stopped pulling.
 */
export function freeloaded(self: Racer, partners: Racer[], unanswered: number, t: number): boolean {
  const latest = self.pulls[self.pulls.length - 1]
  if (
    self.deal?.state !== 'refusing' &&
    latest !== undefined &&
    t - latest < breakawayTuning.answerSeconds
  )
    return false
  const since = self.pulls[self.pulls.length - unanswered]
  const racing = partners.filter((x) => x.finishedAt === null)
  return since !== undefined && racing.some((x) => x.turnAt < since)
}

/** The deal to show, which keeps its time until its state changes. A deal never struck cannot be done. */
export function nextDeal(
  deal: Deal | null,
  working: boolean,
  refusing: boolean,
  t: number,
): Deal | null {
  if (!working && !deal) return null
  const state = !working ? 'done' : refusing ? 'refusing' : 'working'
  return deal?.state === state ? deal : { state, at: t }
}
