// Who behind a breakaway chases it, and when they give up. Pure, like the Race that uses it.
import { breakawayTuning, roadGroups } from './breakaway'
import type { Racer } from './raceSim'
import { coverTuning, legTuning, tactics, unansweredFor, type Chasing, type Style } from './tactics'

export type Chase = {
  /** Willing to take turns: drawn once a breakaway. */
  works: boolean
  /** The best gap to the breakaway's last rider so far (given up: the gap it must beat), and when it was set. */
  gap: number
  since: number
  gaveUp: boolean
  /** Race time its group started chasing. */
  began: number
  /** The breakaway's last rider, whom the gap is to. */
  tail: string
  /** Race time the breakaway went, or null while there is one. */
  gone: number | null
}

export const chaseTuning = {
  /** Chance of working on fresh Legs. */
  odds: { attacker: 0.7, engine: 0.9, sitter: 0.15 },
  hopeless: 170,
  retry: 100,
  stall: 60,
  /** Meters the gap must close by to count as shrunk. */
  shrink: 0.2,
  /** Meters it must close by, under `retry`, before a chase that gave up starts again. */
  retryShrink: 10,
  /** Least share of its FTP at the head of a chase. */
  effort: 1.6,
  /** The hardest each style rides in a chase turn, as a share of its FTP. Never past its own sprint. */
  most: { attacker: 1.75, engine: 1.6, sitter: 1.3 },
  /** Below this share of its Legs a chaser holds back, so a tired group can't spend all in one pull. */
  tiredLegs: 0.6,
  tiredEffort: 1.15,
  /** Share of its FTP one that won't work finds to hold a chaser's wheel. */
  hold: 1.5,
  /** Seconds a chaser spends at the head before it swings off. */
  turn: { attacker: 20, engine: 26, sitter: 12 },
  /** Share of its FTP one that won't work rides at when it finds itself at the head. */
  easy: 0.75,
}

/** What the chasing group as a whole is doing, to tell the rider. */
export type ChaseNews = {
  state: 'working' | 'refusing' | 'done'
  at: number
  /** Who was working then. */
  names: string[]
  /** Race time someone in the group was last working. */
  worked?: number
}

/** Seconds with nobody working, or since a chase began, before it is said that nobody will pull. */
const settling = 10

export const chaseOdds = (style: Style, legs: number, tired: boolean): number => {
  const { fresh, spent } = coverTuning
  if (tired) return 0
  return chaseTuning.odds[style] * Math.min(1, Math.max(0, (legs - spent) / (fresh - spent)))
}

type Shared = Pick<Chase, 'gap' | 'since' | 'gaveUp' | 'began' | 'tail'>

/**
 * The group's standing now, from what it had. `gap` is from its head to the breakaway's last rider, and
 * `was` is who that was before.
 */
function judge(had: Chase | null, head: Racer, tail: Racer, was: Racer, t: number): Shared {
  const gap = tail.meters - head.meters
  const { hopeless, retry, stall, shrink } = chaseTuning
  // Another rider last is not the gap shrinking or growing, so the best moves with it.
  let { gap: best, since } = had
    ? { gap: had.gap + tail.meters - was.meters, since: had.since }
    : { gap, since: t }
  let gaveUp = had?.gaveUp ?? false
  const began = had?.began ?? t
  if (gaveUp) {
    const shrinking = gap <= best - chaseTuning.retryShrink
    if (shrinking || gap > best) best = gap
    if (shrinking && gap < retry) return { gap, since: t, gaveUp: false, began, tail: tail.id }
    return { gap: best, since, gaveUp, began, tail: tail.id }
  }
  // There is no chase in the neutral start, so nothing is running out.
  if (gap <= best - shrink || head.meters < tactics.neutralMeters) {
    best = gap
    since = t
  }
  gaveUp = gap > hopeless || t - since >= stall - 1e-9
  return gaveUp
    ? { gap, since: t, gaveUp, began, tail: tail.id }
    : { gap: best, since, gaveUp, began, tail: tail.id }
}

/** Sets `chase` on every rider behind a breakaway and clears it on the rest. Call after `markBreakaway`. */
export function markChase(racers: Racer[], t: number, random: () => number): Racer[] {
  const away = racers.filter((x) => x.inBreakaway)
  if (away.length === 0)
    return racers.map((x) => {
      if (!x.chase) return x
      const gone = x.chase.gone ?? t
      const kept = x.finishedAt === null && t - gone <= breakawayTuning.rejoinSeconds
      return { ...x, chase: kept ? { ...x.chase, gone } : null }
    })
  const tail = away.reduce((a, b) => (b.meters < a.meters ? b : a))
  const standing = new Map<string, Shared>()
  for (const group of roadGroups(racers)) {
    if (group[0]!.inBreakaway) continue
    const had = group.find((x) => x.chase)?.chase ?? null
    const was = racers.find((x) => x.id === had?.tail) ?? tail
    const shared = judge(had, group[0]!, tail, was, t)
    for (const x of group) standing.set(x.id, shared)
  }
  return racers.map((x) => {
    if (x.inBreakaway || x.finishedAt !== null) return x.chase ? { ...x, chase: null } : x
    const shared = standing.get(x.id)
    // Down or at the roadside, it is in no group, and keeps what it had.
    if (!shared) return x
    const works =
      x.chase?.works ?? (x.style === null || random() < chaseOdds(x.style, x.legs, x.tired))
    return { ...x, chase: { ...shared, works, gone: null } }
  })
}

/** No other rider has had a turn since this one's `unanswered`th-last. */
export function unhelped(self: Racer, others: Racer[], unanswered: number, t: number): boolean {
  const latest = self.pulls[self.pulls.length - 1]
  if (latest !== undefined && t - latest < breakawayTuning.answerSeconds) return false
  const since = self.pulls[self.pulls.length - unanswered]
  const racing = others.filter((x) => x.finishedAt === null)
  return since !== undefined && racing.length > 0 && racing.every((x) => x.turnAt < since)
}

/**
 * What a rider does about the breakaway, or null when it is not chasing one. `group` is its road group,
 * and `left` the meters it has to ride. One given up is off even when alone.
 */
export function chasingRole(x: Racer, group: Racer[], left: number, t: number): Chasing {
  const { chase, profile, move } = x
  if (!chase || chase.gone !== null) return null
  if (left <= tactics.truce || x.meters < tactics.neutralMeters) return null
  if (chase.gaveUp) return 'off'
  if (group.length < 2 || !profile) return null
  // It quits on less in its Legs than it takes to start.
  const legs = move.inChase ? x.legs > tactics.breakLegs : x.legs >= legTuning.recovered
  const others = group.filter((o) => o !== x)
  const stopped =
    !chase.works ||
    x.tired ||
    t < x.letGoUntil ||
    !legs ||
    unhelped(x, others, unansweredFor(profile.style), t)
  return stopped ? 'sit' : 'work'
}

/** The rider's news of its group's chase, which keeps its time until its state changes. */
export function chaseNews(dog: Racer, group: Racer[], left: number, t: number): ChaseNews | null {
  const { chase, chaseNews: had } = dog
  if (!chase) return null
  const chasing = chase.gone === null && group.length > 1
  if (!chasing || left <= tactics.truce || dog.meters < tactics.neutralMeters) return had
  // Workers swap, answer Attacks and recover, so a short lull is not news.
  const names = group.flatMap((x) => (x.style && x.move.inChase ? [x.name] : []))
  const working = names.length > 0
  const worked = working ? t : had?.worked
  const lull = !working && t - Math.max(chase.began, worked ?? 0) < settling
  if (!chase.gaveUp && lull) return had
  const state = chase.gaveUp ? 'done' : working ? 'working' : 'refusing'
  // What has been said, names and all, holds long enough to be read.
  if (had && (had.state === state || t - had.at < settling)) return { ...had, worked }
  return { state, at: t, names, worked }
}
