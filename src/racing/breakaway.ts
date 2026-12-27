// Who is in a breakaway, and who in it has worked. Pure, like the Race that uses it.
import { drafting } from './physics'
import type { Racer } from './raceSim'

export type Deal = { state: 'working' | 'refusing' | 'done'; at: number }

export const breakawayTuning = { clear: 25, turnSeconds: 5 } as const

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

/** The breakaway as it stands at `t`, with the head's turn counted. */
export function markBreakaway(racers: Racer[], t: number): Racer[] {
  const [lead = [], next] = roadGroups(racers)
  const racing = racers.filter((x) => x.finishedAt === null).length
  const away =
    lead.length <= racing / 2 &&
    (lead.some((x) => x.inBreakaway) ||
      (next !== undefined &&
        lead[lead.length - 1]!.meters - next[0]!.meters >= breakawayTuning.clear))
  return racers.map((x) => {
    if (!away || !lead.includes(x))
      return { ...x, inBreakaway: false, headSince: null, pulls: [], deal: null }
    const headSince = x === lead[0] ? (x.headSince ?? t) : null
    const turned = headSince !== null && t - headSince >= breakawayTuning.turnSeconds
    return {
      ...x,
      inBreakaway: true,
      headSince,
      turnAt: turned || !x.inBreakaway ? t : x.turnAt,
      pulls: x.inBreakaway ? x.pulls : [],
    }
  })
}

/** The rest of a rider's group, head first, whether or not it is a breakaway. */
export function partnersOf(racers: Racer[], self: Racer): Racer[] {
  const group = roadGroups(racers).find((g) => g.includes(self))
  return group ? group.filter((x) => x !== self) : []
}

/** Whether a rider has taken `unanswered` turns with none back from any partner still racing. */
export function freeloaded(self: Racer, partners: Racer[], unanswered: number): boolean {
  const since = self.pulls[self.pulls.length - unanswered]
  const racing = partners.filter((x) => x.finishedAt === null)
  return since !== undefined && racing.length > 0 && racing.every((x) => x.turnAt < since)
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
