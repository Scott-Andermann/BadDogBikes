// How an NPC races. Each one scores the moves open to it from what it can see (gaps, speeds, who has been on
// the front) plus its own legs, weighted by its style. Speed always comes from watts its legs can pay for.
import { drafting, effortFor, speedAt } from './physics'

export type Style = 'attacker' | 'engine' | 'sitter'
export type MoveKind =
  'sit' | 'pull' | 'swap' | 'attack' | 'surge' | 'intervals' | 'chase' | 'recover' | 'sprint'

export type Move = {
  kind: MoveKind
  /** Race time the move began, and the earliest and latest it can end. */
  from: number
  least: number
  until: number
  /** Share of the NPC's threshold, for moves ridden at a set effort. */
  effort: number
}

export type StyleTraits = {
  text: string
  /** Sustainable effort, as a share of the rider's FTP. */
  threshold: number
  aggression: number
  work: number
  patience: number
  /** Hardest effort for closing a gap and for the sprint, as a share of threshold. */
  snap: number
  sprint: number
  sprintFrom: number
  /** Seconds it is happy to spend on the front. */
  turn: number
}

export const styles: Record<Style, StyleTraits> = {
  attacker: {
    text: 'Attacks early and often',
    threshold: 0.95,
    aggression: 0.7,
    work: 0.3,
    patience: 0.15,
    snap: 1.45,
    sprint: 1.7,
    sprintFrom: 380,
    turn: 35,
  },
  engine: {
    text: 'Pulls, surges and never lets a gap go',
    threshold: 0.95,
    aggression: 0.25,
    work: 0.75,
    patience: 0.1,
    snap: 1.25,
    sprint: 1.65,
    sprintFrom: 520,
    turn: 80,
  },
  sitter: {
    text: 'Hides on wheels and saves it for the sprint',
    threshold: 0.92,
    aggression: 0.1,
    work: 0.05,
    patience: 0.6,
    snap: 1.4,
    sprint: 1.85,
    sprintFrom: 290,
    turn: 15,
  },
}

export const tactics = {
  /** No attacks before this many meters. */
  neutralMeters: 500,
  racePace: 0.9,
  /** Below this share of race-pace speed, the group has gone slow. */
  slowPace: 0.965,
  finale: 600,
  attackCooldown: 75,
  /** Extra legs an NPC keeps before it moves, shrinking over the last `reserveUntil` meters. */
  reserve: 0.6,
  reserveUntil: 5500,
  intervalSeconds: 30,
  /** A gap bigger than this is too far to see as a wheel to ride back to. */
  giveUpGap: 170,
  tiredCap: 0.88,
  noise: 0.16,
} as const

/** What an NPC can see, plus its own legs. Gaps are in track meters; null when nobody is there. */
export type View = {
  t: number
  meters: number
  left: number
  raceMeters: number
  legs: number
  tired: boolean
  gapAhead: number | null
  speedAhead: number
  gapBehind: number | null
  /** Seconds since the NPC took the front, 0 when someone is ahead. */
  frontSeconds: number
  speed: number
  lastAttackEnd: number
}

const sustained = (kind: MoveKind) => kind === 'attack' || kind === 'surge' || kind === 'intervals'
export const isHard = (kind: MoveKind): boolean =>
  sustained(kind) || kind === 'chase' || kind === 'sprint'

/** The best move for now. `random` returns 0–1. */
export function chooseMove(style: Style, v: View, now: Move, random: () => number): Move {
  const s = styles[style]
  const begin = (kind: MoveKind, effort: number, least: number, most: number): Move => ({
    kind,
    effort,
    from: v.t,
    least: v.t + least,
    until: v.t + most,
  })

  const dropped = v.gapAhead !== null && v.gapAhead > drafting.wheel + 4
  // Nobody lets a wheel go in the final stretch, so a gap there starts the sprint early.
  if (v.left <= s.sprintFrom || (dropped && v.left <= tactics.finale))
    return now.kind === 'sprint' ? now : begin('sprint', s.sprint, 999, 999)
  if (v.t < now.least && !(v.tired && isHard(now.kind))) return now
  if (v.tired) return begin('recover', 0.7, 6, 20)

  const front = v.gapAhead === null
  const lost = !front && v.gapAhead! > tactics.giveUpGap
  const neutral = v.meters < tactics.neutralMeters
  const progress = v.meters / v.raceMeters
  const paceAhead = front ? v.speed : v.speedAhead
  const slow = paceAhead < speedAt(tactics.racePace) * tactics.slowPace
  const rested = v.t - v.lastAttackEnd > tactics.attackCooldown
  const away = front && (v.gapBehind === null || v.gapBehind > 12)
  // Bold styles attack on tired legs and sometimes pay for it, but far from the finish everyone keeps some back.
  const bold =
    0.45 - s.aggression * 0.5 + tactics.reserve * Math.min(1, v.left / tactics.reserveUntil)
  const canAttack = !neutral && !dropped && rested && !away && v.legs > bold

  const options: { score: number; make: () => Move }[] = [
    // Riding on a wheel costs a quarter less, so it is the default unless something better comes up.
    {
      score: front
        ? -0.2 + s.patience * 0.5
        : 0.45 + s.patience * 0.5 + (1 - v.legs) * 0.4 - (lost ? 0.5 : 0),
      make: () => begin('sit', 0.92, 3, 12),
    },
    {
      score: front
        ? 0.5 + s.work * 0.4 + (away ? 0.4 : 0) - v.frontSeconds / (s.turn * 2.5)
        : lost
          ? 0.7
          : slow && !dropped
            ? 0.35 + s.work * 0.7
            : -1,
      make: () => begin('pull', away || lost ? 0.98 : tactics.racePace, 6, 20),
    },
    {
      score: front && !away ? (v.frontSeconds / s.turn) * 0.6 : -1,
      make: () => begin('swap', 0.6, 4, 25),
    },
    {
      score: canAttack
        ? s.aggression * 0.75 +
          (v.legs - bold) * 0.6 +
          (slow ? 0.3 : 0) +
          (progress > 0.75 ? 0.15 : 0)
        : -1,
      make: () =>
        begin('attack', 1.4 + random() * (0.2 + s.aggression * 0.3), 20, 20 + random() * 25),
    },
    {
      score: canAttack ? s.work * 0.45 + (v.legs - 0.45) * 0.6 + (slow ? 0.2 : 0) : -1,
      make: () => begin('surge', 1.12 + random() * 0.08, 45, 45 + random() * 30),
    },
    {
      score:
        canAttack && v.legs > 0.7 && progress > 0.2 && progress < 0.8
          ? 0.25 + (s.work + s.aggression) * 0.3
          : -1,
      make: () => {
        const rounds = (3 + Math.floor(random() * 3)) * 2 * tactics.intervalSeconds
        return begin('intervals', 1.25, rounds, rounds)
      },
    },
    {
      // Patient riders let the others close it first; nobody waits for long near the finish.
      score:
        dropped && !lost && v.legs > 0.15
          ? 0.75 + v.legs * 0.5 + progress * 0.3 - s.patience * 0.3 - v.gapAhead! / 300
          : -1,
      make: () => begin('chase', 1.1, 3, 40),
    },
  ]
  let best = options[0]!,
    top = -Infinity
  for (const option of options) {
    const score = option.score + (random() - 0.5) * 2 * tactics.noise
    if (option.score > -1 && score > top) {
      best = option
      top = score
    }
  }
  return best.make()
}

/**
 * Effort (share of the rider's FTP) and whether the NPC is happy to stay on the wheel ahead.
 * `drag` is the share of air drag left in its current draft.
 */
export function rideMove(
  style: Style,
  v: View,
  move: Move,
  drag: number,
): { effort: number; follow: boolean } {
  const s = styles[style]
  const cap = v.tired ? tactics.tiredCap : Infinity
  const out = (share: number, follow: boolean) => ({
    effort: Math.min(share, cap) * s.threshold,
    follow,
  })
  switch (move.kind) {
    // On the front with no wish to work, the pace drops until someone else takes over.
    case 'sit':
      return out(
        v.gapAhead === null
          ? 0.74
          : v.gapAhead < drafting.wheel + 4 && v.legs > 0.3
            ? 1.08
            : move.effort,
        true,
      )
    case 'recover':
      return out(v.gapAhead === null ? 0.65 : move.effort, true)
    case 'swap':
      return out(move.effort, true)
    case 'intervals': {
      const hard = Math.floor((v.t - move.from) / tactics.intervalSeconds) % 2 === 0
      return out(hard ? move.effort : 0.8, !hard)
    }
    case 'chase': {
      const needed = effortFor(v.speedAhead * 1.04 + 0.2, drag) / s.threshold
      return out(Math.min(s.snap, Math.max(1.02, needed)), true)
    }
    case 'sprint': {
      // Spend what is left in the legs evenly over the meters that are left.
      const seconds = Math.max(3, v.left / Math.max(v.speed, 8))
      return out(Math.min(move.effort, 1 + (v.legs * legTuning.seconds) / seconds), false)
    }
    default:
      return out(move.effort, false)
  }
}

export const legTuning = {
  /** Seconds at double threshold that empty a full store. */
  seconds: 80,
  refill: 0.35,
  /** An empty rider stays capped until the store is back to this. */
  recovered: 0.3,
} as const

/** Effort store after `dt` at `effort`, as a share of this rider's threshold. */
export const tire = (legs: number, effort: number, dt: number): number => {
  const over = effort - 1
  return Math.min(
    1,
    Math.max(0, legs - ((over > 0 ? over : over * legTuning.refill) * dt) / legTuning.seconds),
  )
}
