// Spotting an Attack. NPCs don't see watts, so they go by what's on the road: who is pulling away.
// Pure, like the Race that uses it.
import { roadGroups } from './breakaway'
import { drafting, speedAt } from './physics'
import { sharesFile } from './raceFiles'
import { raceTuning, type Racer } from './raceSim'
import { coverOdds, coverTuning, tactics } from './tactics'

/**
 * `at` is when the answer is due, then, once `going` is settled, when it was decided, or when the Attack
 * ended if that left others undecided.
 */
export type Answer = { id: string; at: number; going: boolean | null }
export type Attack = {
  since: number
  easedSince: number | null
  endedAt: number | null
  answers: Answer[]
  /** Someone asked may yet be going but has no answer here: it was sprinting, or the Attack ended first. */
  unanswered?: boolean
}

export const attackTuning = {
  /** Times the median pace nearby, and times race pace. */
  faster: 1.08,
  /** Seconds of pulling away before it is an Attack. */
  spot: 2,
  longest: 30,
  /** Seconds below the race-pace margin that end it. */
  eased: 3,
  /** Share of its speed a rider can lose while pulling away. More is momentum running out, on a climb say. */
  slowing: 0.02,
  /** Seconds after one ends before the same rider can start another. */
  rest: 10,
  /** Meters either side that count as nearby. */
  near: 30,
  /** Seconds from spotting to deciding. */
  react: [1, 3],
} as const

export type Sense = { pace: (x: Racer) => number; cornering: (x: Racer) => boolean }

export const attacking = (x: Racer): boolean => x.attack !== null && x.attack.endedAt === null

/** Race times are sums of steps, so a span of whole seconds can come up a hair short. */
const lasted = (since: number, t: number, seconds: number) => t - since >= seconds - 1e-9

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

const moving = (x: Racer) => x.speed > raceTuning.stoppedSpeed

/** Nobody still pending will be asked, so what was decided becomes news now. */
function ended(attack: Attack, t: number): Attack {
  const { answers } = attack
  const decided = answers.filter((a) => a.going !== null)
  if (decided.length === answers.length) return { ...attack, endedAt: t }
  return { ...attack, endedAt: t, unanswered: true, answers: decided.map((a) => ({ ...a, at: t })) }
}

/** Starts and ends Attacks, leaving each new one with an answer owed by every NPC who was with the attacker. */
export function markAttacks(
  racers: Racer[],
  t: number,
  sense: Sense,
  random: () => number,
): Racer[] {
  const groups = roadGroups(racers)
  const road = groups.flat()
  const paces = new Map(road.map((x) => [x.id, sense.pace(x)]))
  const cornering = new Set(road.filter(sense.cornering).map((x) => x.id))
  const margin = attackTuning.faster * speedAt(tactics.racePace)

  const pullingAway = (x: Racer): boolean => {
    if (!moving(x) || x.move.kind === 'cover' || x.move.inChase || cornering.has(x.id)) return false
    const nearby = road.filter(
      (o) => o !== x && moving(o) && Math.abs(o.meters - x.meters) <= attackTuning.near,
    )
    if (nearby.length === 0 || nearby.some((o) => cornering.has(o.id))) return false
    const pace = paces.get(x.id)!
    const around = median(nearby.map((o) => paces.get(o.id)!))
    return pace >= margin && pace >= attackTuning.faster * around
  }

  const marked = new Map<string, Racer>()
  const followers = new Set<string>()

  const resting = (x: Racer): boolean => {
    const ended = x.attack?.endedAt ?? null
    return ended !== null && !lasted(ended, t, attackTuning.rest)
  }
  /** Whether a marked wheel is taking those behind with it. An Attack that timed out still does while it goes on. */
  const towing = (x: Racer): boolean =>
    attacking(x) || followers.has(x.id) || (resting(x) && pullingAway(x))

  const goOn = (x: Racer, attack: Attack): Racer => {
    const eased = !cornering.has(x.id) && paces.get(x.id)! < margin
    const easedSince = eased ? (attack.easedSince ?? t) : null
    const over =
      !moving(x) ||
      lasted(attack.since, t, attackTuning.longest) ||
      (easedSince !== null && lasted(easedSince, t, attackTuning.eased))
    const next = { ...attack, easedSince }
    return { ...x, burst: null, attack: over ? ended(next, t) : next }
  }

  const watch = (x: Racer, group: Racer[]): Racer => {
    // Head first, so the wheel ahead has already been marked this step.
    const next = road
      .slice(0, road.indexOf(x))
      .reverse()
      .find((o) => sharesFile(x, o))
    const wheel =
      next && next.meters - x.meters <= drafting.wheel * 1.6 ? marked.get(next.id)! : null
    const following = wheel !== null && towing(wheel)
    if (following) followers.add(x.id)
    const slowed = x.burst && x.speed < (1 - attackTuning.slowing) * x.burst.speed
    if (following || slowed || resting(x) || !pullingAway(x))
      return x.burst ? { ...x, burst: null } : x
    const burst = x.burst ?? { since: t, speed: x.speed, group: group.map((o) => o.id) }
    // The wheel ahead may yet prove to be the attacker, so wait for it.
    if (wheel?.burst || !lasted(burst.since, t, attackTuning.spot)) return { ...x, burst }
    const [least, most] = attackTuning.react
    const answers = racers
      .filter((o) => o !== x && o.style !== null && burst.group.includes(o.id))
      .map((o) => ({ id: o.id, at: t + least + random() * (most - least), going: null }))
    return { ...x, burst: null, attack: { since: t, easedSince: null, endedAt: null, answers } }
  }

  for (const group of groups)
    for (const x of group) marked.set(x.id, attacking(x) ? goOn(x, x.attack!) : watch(x, group))

  // Anyone off the road (finished, spilled or aside) is no longer attacking.
  return racers.map(
    (x) =>
      marked.get(x.id) ?? {
        ...x,
        burst: null,
        attack: attacking(x) ? ended(x.attack!, t) : x.attack,
      },
  )
}

/** Settles each answer that has come due: the NPC goes with the attacker, or lets it go. */
export function answerAttacks(racers: Racer[], t: number, random: () => number): Racer[] {
  const now = new Map(racers.map((x) => [x.id, x]))
  for (const { id } of racers) {
    const attacker = now.get(id)!
    if (!attacking(attacker)) continue
    let { unanswered } = attacker.attack!
    const answers = attacker.attack!.answers.flatMap((answer): Answer[] => {
      if (answer.going !== null || answer.at > t) return [answer]
      const npc = now.get(answer.id)!
      const { kind, inBreak } = npc.move
      // Out of the running, or busy with a move of its own: it is never asked.
      if (
        npc.finishedAt !== null ||
        npc.traps.spill ||
        kind === 'attack' ||
        kind === 'sprint' ||
        kind === 'cover'
      ) {
        if (kind === 'sprint') unanswered = true
        return []
      }
      // Still up the road: it can only answer once the attacker has come past.
      if (npc.meters > attacker.meters + 1) return [answer]
      const going = random() < coverOdds(npc.style!, npc.legs, npc.tired)
      now.set(
        npc.id,
        going
          ? {
              ...npc,
              move: {
                kind: 'cover',
                target: id,
                effort: 1.4,
                from: t,
                least: t,
                until: t + attackTuning.longest,
                inBreak,
              },
              lastAttackEnd: kind === 'surge' ? t : npc.lastAttackEnd,
            }
          : { ...npc, letGoUntil: t + coverTuning.letGoSeconds },
      )
      return [{ ...answer, at: t, going }]
    })
    now.set(id, { ...now.get(id)!, attack: { ...attacker.attack!, answers, unanswered } })
  }
  return racers.map((x) => now.get(x.id)!)
}
