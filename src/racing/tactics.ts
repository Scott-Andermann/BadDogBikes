// How an NPC races. Each one scores the moves open to it from what it can see (gaps, speeds, who has been on
// the front) plus its own legs, weighted by its style. Speed always comes from watts its legs can pay for.
import { chaseTuning } from './chase'
import { drafting, effortFor, speedAt } from './physics'

export type Style = 'attacker' | 'engine' | 'sitter'
export type MoveKind =
  | 'sit'
  | 'pull'
  | 'swap'
  | 'attack'
  | 'surge'
  | 'break'
  | 'work'
  | 'chase'
  | 'recover'
  | 'sprint'
  | 'cover'

/** A rider's part in chasing a breakaway: taking turns, sitting on, or given up. */
export type Chasing = 'work' | 'sit' | 'off' | null

export type Move = {
  kind: MoveKind
  /** Race time the move began, and the earliest and latest it can end. */
  from: number
  least: number
  until: number
  /** Share of the NPC's threshold, for moves ridden at a set effort. */
  effort: number
  /** Part of a breakaway, which a turn on the front or easing back to the group doesn't end. */
  inBreak?: boolean
  /** Part of a turn in a chase. */
  inChase?: boolean
  /** On an attack: how many riders were already dropped when it began. */
  dropped?: number
  /** On a cover: the attacker's id. */
  target?: string
}

type StyleTraits = {
  work: number
  patience: number
  /** Hardest effort for closing a gap, as a share of the NPC's FTP. */
  snap: number
  sprintFrom: number
  /** Seconds it is happy to spend on the front. */
  turn: number
  /** Turns it takes without one back from a partner before it stops pulling. */
  unanswered: number
}

const styles: Record<Style, StyleTraits> = {
  attacker: {
    work: 0.3,
    patience: 0.15,
    snap: 1.45,
    sprintFrom: 380,
    turn: 35,
    unanswered: 2,
  },
  engine: {
    work: 0.75,
    patience: 0.1,
    snap: 1.25,
    sprintFrom: 520,
    turn: 80,
    unanswered: 3,
  },
  sitter: {
    work: 0.05,
    patience: 0.6,
    snap: 1.4,
    sprintFrom: 290,
    turn: 15,
    unanswered: 1,
  },
}

export const unansweredFor = (style: Style): number => styles[style].unanswered

export type RivalId =
  'sparky' | 'rocket' | 'pepper' | 'tread' | 'biscuit' | 'diesel' | 'moxie' | 'nova' | 'ziggy'

export type RivalProfile = Readonly<{
  id: RivalId
  name: string
  style: Style
  /** Sustainable effort, as a share of the player's FTP. */
  ftp: number
  /** Seconds at double FTP that empty a full reserve. */
  durability: number
  /** Peak finishing effort, as a share of the rival's FTP. */
  sprint: number
  /** Willingness to spend effort attacking or closing gaps, from 0 to 1. */
  aggression: number
}>

/** Every named rival. A small field takes one of each style, from the first two. */
export const field = {
  attacker: [
    {
      id: 'sparky',
      name: 'Sparky',
      style: 'attacker',
      ftp: 0.94,
      durability: 74,
      sprint: 1.74,
      aggression: 0.84,
    },
    {
      id: 'rocket',
      name: 'Rocket',
      style: 'attacker',
      ftp: 0.96,
      durability: 88,
      sprint: 1.64,
      aggression: 0.66,
    },
    {
      id: 'pepper',
      name: 'Pepper',
      style: 'attacker',
      ftp: 0.95,
      durability: 80,
      sprint: 1.69,
      aggression: 0.75,
    },
  ],
  engine: [
    {
      id: 'tread',
      name: 'Tread',
      style: 'engine',
      ftp: 0.97,
      durability: 96,
      sprint: 1.62,
      aggression: 0.2,
    },
    {
      id: 'biscuit',
      name: 'Biscuit',
      style: 'engine',
      ftp: 0.95,
      durability: 108,
      sprint: 1.58,
      aggression: 0.3,
    },
    {
      id: 'diesel',
      name: 'Diesel',
      style: 'engine',
      ftp: 0.96,
      durability: 102,
      sprint: 1.6,
      aggression: 0.25,
    },
  ],
  sitter: [
    {
      id: 'moxie',
      name: 'Moxie',
      style: 'sitter',
      ftp: 0.93,
      durability: 73,
      sprint: 1.93,
      aggression: 0.14,
    },
    {
      id: 'nova',
      name: 'Nova',
      style: 'sitter',
      ftp: 0.92,
      durability: 83,
      sprint: 2.02,
      aggression: 0.08,
    },
    {
      id: 'ziggy',
      name: 'Ziggy',
      style: 'sitter',
      ftp: 0.925,
      durability: 78,
      sprint: 1.97,
      aggression: 0.11,
    },
  ],
} as const satisfies {
  [S in Style]: readonly (RivalProfile & { style: S })[]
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
  /** A breakaway is pulled at this share of the NPC's FTP, and given up at this much left in the legs. */
  breakEffort: 1.08,
  breakLegs: 0.15,
  /** Partners race for themselves with this much of the Race left. */
  truce: 1000,
  /** Hardest effort for coming past a partner to take a turn, as a share of the NPC's FTP. */
  pullThrough: 1.2,
  /** A gap bigger than this is too far to see as a wheel to ride back to. */
  giveUpGap: 170,
  /** A wheel up to this far ahead of one sitting on a chase is one it has just lost. */
  lostWheel: 25,
  tiredCap: 0.88,
  /** Out of a corner an NPC gets back up to speed at this share of its FTP, or more when it is racing hard. */
  cornerKick: 1.2,
  cornerSprint: 1.5,
  /** Meters past a corner's exit that the push can last. */
  cornerRun: 60,
  /** It stops at this share of the speed its current effort holds. */
  upToSpeed: 0.97,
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
  /** Its group heads the Race, with someone left behind. */
  clear: boolean
  /** How many others are in the group. */
  partners: number
  breakaway: boolean
  /** Seconds the rider directly ahead has been at the head of the breakaway, or 0. */
  leaderSeconds: number
  /** A partner has had no turn for too long. */
  freeloaded: boolean
  /** Riders behind the NPC's group. */
  dropped: number
  /** It chose to let an Attack go, and is not chasing yet. */
  letGo: boolean
  /** The attacker being covered, or null unless covering. */
  target: { onWheel: boolean; speed: number } | null
  chasing: Chasing
  /** At the head of its group, however far ahead the next rider is. */
  atHead: boolean
}

export const coverTuning = {
  /** Chance of going with an Attack on fresh legs. */
  odds: { attacker: 0.85, engine: 0.7, sitter: 0.4 },
  /** Legs that count as fresh, and legs too spent to go at all. */
  fresh: 0.7,
  spent: 0.3,
  letGoSeconds: 15,
} as const

export const coverOdds = (style: Style, legs: number, tired: boolean): number => {
  const { odds, fresh, spent } = coverTuning
  if (tired) return 0
  return odds[style] * Math.min(1, Math.max(0, (legs - spent) / (fresh - spent)))
}

const sustained = (kind: MoveKind) =>
  kind === 'attack' || kind === 'surge' || kind === 'break' || kind === 'work'
export const isHard = (kind: MoveKind): boolean =>
  sustained(kind) || kind === 'chase' || kind === 'sprint' || kind === 'cover'
/** The moves ridden flat out from a corner's exit, not just back up to speed. */
export const sprintsOut = (kind: MoveKind): boolean =>
  kind === 'attack' || kind === 'chase' || kind === 'sprint' || kind === 'cover'

/** The best move for now. `random` returns 0–1. */
export function chooseMove(profile: RivalProfile, v: View, now: Move, random: () => number): Move {
  const s = styles[profile.style]
  const { aggression, sprint } = profile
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
    return now.kind === 'sprint' ? now : begin('sprint', sprint, 999, 999)
  const neutral = v.meters < tactics.neutralMeters
  const partnered = !neutral && v.partners > 0 && v.breakaway && v.left > tactics.truce
  // Nobody sees an attack through against a partner.
  const turnOnPartner = partnered && (now.kind === 'attack' || now.kind === 'surge')
  if (v.t < now.least && !(v.tired && isHard(now.kind)) && !turnOnPartner) return now
  if (v.tired) return begin('recover', 0.7, 6, 20)
  if (now.kind === 'cover' && v.t < now.until && v.legs > tactics.breakLegs) return now
  if (v.chasing === 'sit') return begin('sit', 0.92, 3, 12)
  if (v.chasing === 'work') {
    if (now.kind === 'swap' && v.t < now.until) return now
    const turnDone =
      now.kind === 'work' &&
      v.atHead &&
      v.gapBehind !== null &&
      v.gapBehind <= 12 &&
      v.frontSeconds > chaseTuning.turn[profile.style]
    const next = turnDone ? begin('swap', 0.6, 4, 25) : begin('work', chaseTuning.effort, 6, 12)
    return { ...next, inChase: true }
  }

  const front = v.gapAhead === null
  const lost = !front && v.gapAhead! > tactics.giveUpGap
  const progress = v.meters / v.raceMeters
  // Everyone in a breakaway works in it. Alone, an attack that opened a gap becomes one.
  // An attack counts only if it has dropped someone who was still there when it began.
  const escaping = now.inBreak || (now.kind === 'attack' && v.dropped > (now.dropped ?? 0))
  const solo = v.partners === 0 && !neutral && v.clear && escaping
  // A spent partner waits until it has recovered, or it would quit and rejoin on the same legs.
  const fit = partnered && !now.inBreak ? v.legs >= legTuning.recovered : v.legs > tactics.breakLegs
  if (fit && (partnered || solo)) {
    if (now.kind === 'swap' && v.t < now.until) return now
    if (v.freeloaded) return { ...begin('sit', 0.92, 6, 12), inBreak: true }
    const turnDone =
      now.kind === 'break' &&
      front &&
      v.gapBehind !== null &&
      v.gapBehind <= 12 &&
      v.frontSeconds > s.turn
    const next = turnDone ? begin('swap', 0.6, 4, 25) : begin('break', tactics.breakEffort, 6, 12)
    return { ...next, inBreak: true }
  }
  // Caught, spent or never clear: it sits back in before it tries again.
  if (now.inBreak || now.kind === 'attack') return begin('sit', 0.92, 3, 12)
  const paceAhead = front ? v.speed : v.speedAhead
  const slow = paceAhead < speedAt(tactics.racePace) * tactics.slowPace
  const rested = v.t - v.lastAttackEnd > tactics.attackCooldown
  const away = front && (v.gapBehind === null || v.gapBehind > 12)
  // Bold styles attack on tired legs and sometimes pay for it, but far from the finish everyone keeps some back.
  const bold =
    0.45 - aggression * 0.5 + tactics.reserve * Math.min(1, v.left / tactics.reserveUntil)
  const canAttack = !neutral && !partnered && !dropped && rested && !away && v.legs > bold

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
        ? aggression * 0.75 +
          (v.legs - bold) * 0.6 +
          (slow ? 0.3 : 0) +
          (progress > 0.75 ? 0.15 : 0)
        : -1,
      make: () => {
        const seconds = 20 + random() * 20
        const effort = 1.4 + random() * (0.2 + aggression * 0.3)
        return { ...begin('attack', effort, seconds, seconds), dropped: v.dropped }
      },
    },
    {
      score: canAttack ? s.work * 0.45 + (v.legs - 0.45) * 0.6 + (slow ? 0.2 : 0) : -1,
      make: () => begin('surge', 1.12 + random() * 0.08, 45, 45 + random() * 30),
    },
    {
      // Patient riders let the others close it first; nobody waits for long near the finish.
      score:
        v.chasing !== 'off' && dropped && !lost && !v.letGo && v.legs > 0.15
          ? 0.72 +
            v.legs * 0.5 +
            progress * 0.3 +
            aggression * 0.15 -
            s.patience * 0.3 -
            v.gapAhead! / 300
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
  profile: RivalProfile,
  v: View,
  move: Move,
  drag: number,
): { effort: number; follow: boolean } {
  const s = styles[profile.style]
  const cap = v.tired ? tactics.tiredCap : Infinity
  // Letting an Attack go also means not riding after it by another name.
  const held = v.letGo && ['sit', 'pull', 'break'].includes(move.kind) ? tactics.racePace : Infinity
  const out = (share: number, follow: boolean) => ({
    effort: Math.min(share, cap, held) * profile.ftp,
    follow,
  })
  // The hardest it rides for the chase: never past its sprint, and much less on tired Legs.
  const limit = Math.min(
    profile.sprint,
    v.legs < chaseTuning.tiredLegs ? chaseTuning.tiredEffort : chaseTuning.most[profile.style],
  )
  const onWheel = () => v.gapAhead !== null && v.gapAhead < drafting.wheel + 4
  const sit = () =>
    out(v.gapAhead === null ? 0.74 : onWheel() && v.legs > 0.3 ? 1.08 : move.effort, true)
  switch (move.kind) {
    // On the front with no wish to work, the pace drops until someone else takes over.
    case 'sit':
      // Sitting on or given up, it still gets back to its group's wheel when that slips a few meters.
      if (
        v.chasing !== null &&
        v.chasing !== 'work' &&
        !v.atHead &&
        !onWheel() &&
        v.gapAhead !== null &&
        v.gapAhead < tactics.lostWheel
      ) {
        const needed = effortFor(v.speedAhead * 1.04 + 0.2, drag) / profile.ftp
        return out(Math.min(limit, Math.max(1.1, needed)), true)
      }
      // One that won't work finds itself at the head of a chase and lets the pace go.
      if (v.chasing !== 'sit') return sit()
      if (v.atHead) return out(chaseTuning.easy, true)
      return onWheel() && v.legs > 0.3 ? out(Math.min(limit, chaseTuning.hold), true) : sit()
    case 'cover': {
      if (!v.target) return sit()
      if (v.target.onWheel) return out(s.snap, true)
      // Around whoever is in the way, so it pays for the wind.
      const needed = effortFor(v.target.speed * 1.04 + 0.2, 1) / profile.ftp
      return out(Math.min(s.snap, Math.max(1.02, needed)), false)
    }
    case 'recover':
      return out(v.gapAhead === null ? 0.65 : move.effort, true)
    case 'swap':
      return out(move.effort, true)
    case 'break': {
      // A rider can't swing off, so a partner who has had its turn is passed.
      if (v.gapAhead === null || v.leaderSeconds <= s.turn)
        return out(move.effort, v.gapAhead !== null)
      const needed = effortFor(v.speedAhead * 1.04 + 0.2, 1) / profile.ftp
      return out(Math.min(tactics.pullThrough, Math.max(move.effort, needed)), false)
    }
    case 'work': {
      const needed = effortFor(v.speedAhead * 1.04 + 0.2, 1) / profile.ftp
      const hard = Math.min(limit, Math.max(chaseTuning.effort, needed))
      if (v.atHead) return out(hard, false)
      if (v.leaderSeconds <= chaseTuning.turn[profile.style])
        return out(Math.min(limit, move.effort), true)
      return out(hard, false)
    }
    case 'chase': {
      const needed = effortFor(v.speedAhead * 1.04 + 0.2, drag) / profile.ftp
      return out(Math.min(s.snap, Math.max(1.02, needed)), true)
    }
    case 'sprint': {
      // Spend what is left in the legs evenly over the meters that are left.
      const seconds = Math.max(3, v.left / Math.max(v.speed, 8))
      return out(Math.min(move.effort, 1 + (v.legs * profile.durability) / seconds), false)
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
export const tire = (
  legs: number,
  effort: number,
  dt: number,
  durability: number = legTuning.seconds,
): number => {
  const over = effort - 1
  return Math.min(
    1,
    Math.max(0, legs - ((over > 0 ? over : over * legTuning.refill) * dt) / durability),
  )
}
