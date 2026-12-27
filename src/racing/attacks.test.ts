import { attacking, markAttacks, type Sense } from './attacks'
import { speedAt } from './physics'
import { createRace, type Racer } from './raceSim'
import { tactics } from './tactics'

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
