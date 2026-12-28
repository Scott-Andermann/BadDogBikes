import { answerAttacks, attacking, markAttacks, type Sense } from './attacks'
import { speedAt } from './physics'
import { createRace, type Racer } from './raceSim'
import { coverOdds, tactics, type MoveKind } from './tactics'

const easy = speedAt(tactics.racePace)
const open: Sense = { pace: (x) => x.speed, cornering: () => false }

/** Riders, the Dog first, at these distances and these multiples of race-pace speed. */
const field = (meters: number[], pace: number[]): Racer[] =>
  createRace(1e5, 1, {}, meters.length).racers.map((x, i) => ({
    ...x,
    meters: meters[i]!,
    speed: pace[i]! * easy,
  }))
const bunch = (...pace: number[]) => field([1000, 996.6, 993.2, 989.8], pace)
const paced = (racers: Racer[], ...pace: number[]) =>
  racers.map((x, i) => ({ ...x, speed: pace[i]! * easy }))

/** Steps every 0.1 s after `from` up to `to`. */
const run = (racers: Racer[], from: number, to: number, sense = open): Racer[] => {
  for (let i = Math.round(from * 10) + 1; i <= Math.round(to * 10); i++)
    racers = markAttacks(racers, i / 10, sense, () => 0.5)
  return racers
}
const attacks = (racers: Racer[]) => racers.map(attacking)
const nobody = [false, false, false, false]

describe('spotting an Attack', () => {
  it('spots a rider pulling away from the group, after 2 seconds', () => {
    const early = run(bunch(1.1, 1, 1, 1), 0, 1.9)
    expect(early[0]!.attack).toBeNull()
    const racers = run(early, 1.9, 2.2)
    const attack = racers[0]!.attack!
    expect(attack.since).toBeCloseTo(2.1)
    expect(attack.answers.map((a) => a.id)).toEqual(racers.slice(1).map((x) => x.id))
    for (const answer of attack.answers) {
      expect(answer.at).toBeCloseTo(attack.since + 2)
      expect(answer.going).toBeNull()
    }
    expect(attacks(racers)).toEqual([true, false, false, false])
  })

  it('does not spot a rider whose speed is falling, as momentum runs out up a ramp', () => {
    // The Route's ramp makes the rider's pace high while its speed on the road drops.
    const ramp: Sense = { ...open, pace: (x) => (x.style ? x.speed : x.speed * 1.5) }
    let racers = bunch(1.3, 1, 1, 1)
    for (let i = 1; i <= 50; i++) {
      const speed = (1.3 - 0.004 * i) * easy
      racers = markAttacks(
        racers.map((x) => (x.style ? x : { ...x, speed })),
        i / 10,
        ramp,
        () => 0.5,
      )
      expect(attacks(racers)).toEqual(nobody)
    }
  })

  it('counts the 2 seconds afresh after a rider slows by more than 2%', () => {
    const start = run(bunch(1.2, 1, 1, 1), 0, 1)
    expect(attacking(run(paced(start, 1.19, 1, 1, 1), 1, 2.2)[0]!)).toBe(true)
    const slowed = run(paced(start, 1.15, 1, 1, 1), 1, 2.2)
    expect(attacking(slowed[0]!)).toBe(false)
    expect(attacking(run(slowed, 2.2, 3.5)[0]!)).toBe(true)
  })

  it('asks those who were with the attacker when it first pulled away', () => {
    const start = run(bunch(1.1, 1, 1, 1), 0, 1)
    const gone = start.map((x, i) => (i === 0 ? { ...x, meters: x.meters + 20 } : x))
    const racers = run(gone, 1, 3)
    expect(racers[0]!.attack!.answers).toHaveLength(3)
  })

  it('does not spot a rider 5% faster than the rest', () => {
    expect(attacks(run(bunch(1.05, 1, 1, 1), 0, 5))).toEqual(nobody)
  })

  it('does not spot the group speeding up together', () => {
    expect(attacks(run(bunch(1.2, 1.2, 1.2, 1.2), 0, 5))).toEqual(nobody)
  })

  it('does not spot a pass of one slow rider among several', () => {
    expect(attacks(run(bunch(1, 0.6, 1, 1), 0, 5))).toEqual(nobody)
  })

  it('does not spot a rider passing a coasting partner at about race pace', () => {
    const pair = field([1000, 996.6, 500, 400], [1.05, 0.85, 1, 1])
    expect(attacks(run(pair, 0, 5))).toEqual(nobody)
  })

  it('does not spot anyone in a corner', () => {
    const cornering = { ...open, cornering: () => true }
    expect(attacks(run(bunch(1.1, 1, 1, 1), 0, 5, cornering))).toEqual(nobody)
  })

  it('does not count a rider following an attacker', () => {
    const racers = field([996.6, 1000, 993.2, 989.8], [1.1, 1.1, 1, 1])
    // Pulling away together: only the front one is attacking.
    expect(attacks(run(racers, 0, 5))).toEqual([false, true, false, false])
    racers[1] = {
      ...racers[1]!,
      attack: { since: 0, easedSince: null, endedAt: null, answers: [] },
    }
    expect(attacks(run(racers, 0, 5))).toEqual([false, true, false, false])
  })

  it('counts the whole line behind an attacker as following', () => {
    const line = field([1000, 996.6, 993.2, 985, 981, 977, 973], [1.1, 1.1, 1.1, 1, 1, 1, 1])
    expect(run(line, 0, 5).map(attacking)).toEqual([true, false, false, false, false, false, false])
  })

  it('waits for the wheel ahead to be spotted first, however long the follower has been fast', () => {
    const alone = run(field([996.6, 1000, 993.2, 989.8], [1.1, 1, 1, 1]), 0, 1)
    const together = run(paced(alone, 1.1, 1.1, 1, 1), 1, 2.5)
    expect(attacks(together)).toEqual(nobody)
    expect(attacks(run(together, 2.5, 5))).toEqual([false, true, false, false])
    // The wheel ahead eases before it is spotted: the follower's 2 seconds already count.
    const dropped = run(paced(together, 1.1, 1, 1, 1), 2.5, 2.6)
    expect(dropped[0]!.attack!.since).toBeCloseTo(2.6)
  })

  it('does not give the follower an Attack when the one it follows times out', () => {
    const under = run(field([996.6, 1000, 993.2, 989.8], [1.1, 1.1, 1, 1]), 0, 3)
    const { since } = under[1]!.attack!
    const resting = run(under, 3, since + 38)
    expect(attacks(resting)).toEqual(nobody)
    expect(resting[0]!.attack).toBeNull()
    const again = run(resting, since + 38, since + 45)
    expect(attacks(again)).toEqual([false, true, false, false])
    expect(again[0]!.attack).toBeNull()
  })

  it('ends when the attacker eases, and rests before another', () => {
    const under = run(bunch(1.1, 1, 1, 1), 0, 3)
    const first = under[0]!.attack!.since
    // Two lapses shorter than 3 s, with a kick between them, do not end it.
    let lapsed = run(paced(under, 1, 1, 1, 1), 3, 5)
    lapsed = run(paced(lapsed, 1.1, 1, 1, 1), 5, 5.5)
    expect(attacking(run(paced(lapsed, 1, 1, 1, 1), 5.5, 7.5)[0]!)).toBe(true)

    const eased = run(paced(under, 1, 1, 1, 1), 3, 6.3)
    const ended = eased[0]!.attack!.endedAt!
    expect(ended).toBeCloseTo(6.1)

    const soon = run(paced(eased, 1.1, 1, 1, 1), ended + 5, ended + 8)
    expect(soon[0]!.attack).toMatchObject({ since: first, endedAt: ended })

    const later = run(paced(eased, 1.1, 1, 1, 1), ended + 11, ended + 14)
    expect(attacking(later[0]!)).toBe(true)
    expect(later[0]!.attack!.since).toBeGreaterThan(ended + 11)
  })

  it('ends after 30 seconds, and when the attacker spills or finishes', () => {
    const under = run(bunch(1.1, 1, 1, 1), 0, 3)
    const { since } = under[0]!.attack!
    expect(attacking(run(under, 3, since + 29.9)[0]!)).toBe(true)
    expect(run(under, 3, since + 30.2)[0]!.attack!.endedAt).toBeCloseTo(since + 30)

    const spilled = under.map((x, i) =>
      i === 0 ? { ...x, traps: { ...x.traps, spill: { at: 3 } as never } } : x,
    )
    expect(run(spilled, 3, 3.1)[0]!.attack!.endedAt).toBeCloseTo(3.1)

    const finished = under.map((x, i) => (i === 0 ? { ...x, finishedAt: 3 } : x))
    expect(run(finished, 3, 3.1)[0]!.attack!.endedAt).toBeCloseTo(3.1)
  })
})

describe('an Attack that ends with an answer still pending', () => {
  const offRoad = (x: Racer): Racer => ({ ...x, finishedAt: 3 })
  const eased = (x: Racer): Racer => ({ ...x, speed: easy })

  it.each([
    ['the attacker eases', eased],
    ['the attacker finishes', offRoad],
  ])('drops it and dates the rest then, when %s', (_, stop) => {
    const under = run(bunch(1.1, 1, 1, 1), 0, 3)
    const [decided, pending] = under[0]!.attack!.answers
    const answers = [{ ...decided!, at: 2.5, going: true }, pending!]
    const waiting = under.map((x, i) =>
      i === 0 ? stop({ ...x, attack: { ...x.attack!, answers } }) : x,
    )
    const attack = run(waiting, 3, 7)[0]!.attack!
    expect(attack.answers).toEqual([{ id: decided!.id, at: attack.endedAt, going: true }])
    expect(attack.unanswered).toBe(true)
  })

  it('leaves the answers’ dates alone when none was pending', () => {
    const under = run(bunch(1.1, 1, 1, 1), 0, 3)
    const answers = under[0]!.attack!.answers.map((a) => ({ ...a, at: 2.5, going: false }))
    const settled = under.map((x, i) =>
      i === 0 ? { ...x, speed: easy, attack: { ...x.attack!, answers } } : x,
    )
    const attack = run(settled, 3, 7)[0]!.attack!
    expect(attack.answers).toEqual(answers)
    expect(attack.unanswered).toBeUndefined()
  })
})

describe('answering an Attack', () => {
  /** The rider at `attacker` is attacking, and the NPC at index 2 owes an answer at 10 s. */
  const owing = (attacker: number, npc: Partial<Racer> = {}): Racer[] =>
    bunch(1, 1, 1, 1).map((x, i) => {
      if (i === 2) return { ...x, ...npc }
      if (i !== attacker) return x
      const answers = [{ id: bunch(1, 1, 1, 1)[2]!.id, at: 10, going: null }]
      return { ...x, meters: 1000, attack: { since: 8, easedSince: null, endedAt: null, answers } }
    })
  const on = (kind: MoveKind) => ({ kind, from: 0, least: 0, until: 99, effort: 1 })
  const goes = () => 0
  const declines = () => 0.99

  it('never sends a tired NPC or one with 30% Legs, and sends by style with fresh ones', () => {
    expect(coverOdds('attacker', 1, true)).toBe(0)
    expect(coverOdds('attacker', 0.3, false)).toBe(0)
    expect(coverOdds('attacker', 0.1, false)).toBe(0)
    expect(coverOdds('attacker', 0.5, false)).toBeCloseTo(0.425)
    for (const legs of [0.7, 1]) {
      expect(coverOdds('attacker', legs, false)).toBe(0.85)
      expect(coverOdds('engine', legs, false)).toBe(0.7)
      expect(coverOdds('sitter', legs, false)).toBe(0.4)
    }
  })

  it('waits until the answer is due', () => {
    const racers = owing(0)
    expect(answerAttacks(racers, 9.9, goes)).toEqual(racers)
  })

  it('gives the same answer to the rider’s Attack and an NPC’s', () => {
    for (const random of [goes, declines]) {
      const [toDog, toNpc] = [0, 1].map((i) => {
        const racers = answerAttacks(owing(i), 10, random)
        const npc = racers[2]!
        return { npc, going: racers[i]!.attack!.answers[0]!.going, target: racers[i]!.id }
      })
      const { target: a, ...first } = toDog!.npc.move
      const { target: b, ...second } = toNpc!.npc.move
      expect(second).toEqual(first)
      expect(toNpc!.going).toBe(toDog!.going)
      expect(toNpc!.npc.letGoUntil).toBe(toDog!.npc.letGoUntil)
      expect([a, b]).toEqual(toDog!.going ? [toDog!.target, toNpc!.target] : [undefined, undefined])
    }
  })

  it('covers the attacker without leaving its breakaway, and rests after a surge it cut short', () => {
    const racers = answerAttacks(owing(0, { move: { ...on('surge'), inBreak: true } }), 10, goes)
    expect(racers[0]!.attack!.answers[0]!.going).toBe(true)
    expect(racers[2]!.move).toEqual({
      kind: 'cover',
      target: 'dog',
      effort: 1.4,
      from: 10,
      least: 10,
      until: 40,
      inBreak: true,
    })
    expect(racers[2]!.lastAttackEnd).toBe(10)
    expect(answerAttacks(owing(0), 10, goes)[2]!.lastAttackEnd).toBe(-999)
  })

  it('marks a decline with 15 seconds of letting go', () => {
    const racers = answerAttacks(owing(0), 10, declines)
    expect(racers[0]!.attack!.answers[0]!.going).toBe(false)
    expect(racers[2]!.letGoUntil).toBe(25)
    expect(racers[2]!.move.kind).toBe('sit')
  })

  it('asks nothing of an NPC already attacking or sprinting', () => {
    const busy: Partial<Racer>[] = [
      { move: on('attack') },
      { move: on('sprint') },
      { move: on('cover') },
      { finishedAt: 9 },
      { traps: { ...bunch(1, 1, 1, 1)[2]!.traps, spill: { at: 9 } as never } },
    ]
    for (const npc of busy) {
      const before = owing(0, npc)
      const after = answerAttacks(before, 10, goes)
      expect(after[0]!.attack!.answers).toEqual([])
      expect(after[2]).toEqual(before[2])
    }
  })

  it('records that a sprinting NPC never answered, as it may well be going', () => {
    const after = answerAttacks(owing(0, { move: on('sprint') }), 10, declines)
    expect(after[0]!.attack!.unanswered).toBe(true)
  })

  it('holds the answer of an NPC still ahead until the attacker has passed it', () => {
    const before = owing(0, { meters: 1001.1 })
    const waiting = answerAttacks(before, 10, goes)
    expect(waiting).toEqual(before)

    const passed = waiting.map((x, i) => (i === 2 ? { ...x, meters: 999 } : x))
    const after = answerAttacks(passed, 12, goes)
    // Dated when it was decided, not when it came due, so it is still news.
    expect(after[0]!.attack!.answers[0]).toMatchObject({ going: true, at: 12 })
    expect(after[2]!.move).toMatchObject({ kind: 'cover', target: 'dog', from: 12 })
  })

  it('sends an NPC after only one of two Attacks due at once', () => {
    const second = owing(1)[1]!
    const racers = answerAttacks(
      owing(0).map((x, i) => (i === 1 ? second : x)),
      10,
      goes,
    )
    expect(racers[2]!.move.target).toBe(racers[0]!.id)
    expect(racers[1]!.attack!.answers).toEqual([])
  })
})

describe('a chase turn', () => {
  it('is not an Attack, though it pulls through 8% faster than the group', () => {
    const racers = bunch(1.08, 1, 1, 1).map((x, i) =>
      i ? x : { ...x, move: { ...x.move, kind: 'work' as const, inChase: true } },
    )
    expect(attacks(run(racers, 0, 5))).toEqual(nobody)
  })
})
