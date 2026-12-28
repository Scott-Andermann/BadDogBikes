import { chaseNews, chaseOdds, chasingRole, markChase, unhelped } from './chase'
import { markBreakaway } from './breakaway'
import { createRace, type Racer } from './raceSim'

/** Four riders at these distances, in order. */
const at = (...meters: number[]): Racer[] =>
  createRace(1e5, 1).racers.map((x, i) => ({ ...x, meters: meters[i]!, effort: 1 }))
const move = (racers: Racer[], ...meters: number[]) =>
  racers.map((x, i) => ({ ...x, meters: meters[i]! }))
const mark = (racers: Racer[], t: number, random = () => 0) =>
  markChase(markBreakaway(racers, t), t, random)
/** One away, three together `gap` meters behind it. */
const behind = (gap: number, lead = 2000) => at(lead, lead - gap, lead - gap - 3, lead - gap - 6)
const gaveUp = (racers: Racer[]) => racers[1]!.chase!.gaveUp

describe('who works', () => {
  it('falls with Legs, from the style’s odds at 70% to nothing at 30%', () => {
    expect(chaseOdds('engine', 0.7, false)).toBeCloseTo(0.9)
    expect(chaseOdds('sitter', 1, false)).toBeCloseTo(0.15)
    expect(chaseOdds('attacker', 0.5, false)).toBeCloseTo(0.35)
    expect(chaseOdds('attacker', 0.3, false)).toBe(0)
    expect(chaseOdds('engine', 1, true)).toBe(0)
  })

  it('is drawn once a breakaway, kept through splits and merges, and forgotten after it', () => {
    let draws = 0
    const random = () => (draws++, 0)
    let racers = mark(behind(80), 10, random)
    expect(draws).toBe(3)
    expect(racers[0]!.chase).toBeNull()
    expect(racers.slice(1).map((x) => x.chase!.works)).toEqual([true, true, true])
    racers = mark(move(racers, 2100, 2000, 1960, 1957), 11, () => 1)
    expect(racers.slice(1).map((x) => x.chase!.works)).toEqual([true, true, true])
    racers = mark(move(racers, 2200, 2100, 2097, 2094), 12, () => 1)
    expect(racers.slice(1).map((x) => x.chase!.works)).toEqual([true, true, true])
    // Caught: the choice is held for the 10 s a Spill could take, then dropped.
    const caught = mark(move(racers, 2303, 2300, 2297, 2294), 20, random)
    expect(caught[1]!.chase).not.toBeNull()
    expect(mark(caught, 30, random)[1]!.chase).not.toBeNull()
    expect(mark(caught, 30.1, random)[1]!.chase).toBeNull()
    // A breakaway that is back within that keeps them without a draw.
    draws = 0
    const again = mark(move(caught, 2400, 2300, 2297, 2294), 25, random)
    expect(draws).toBe(0)
    expect(again[1]!.chase!.works).toBe(true)
  })

  it('counts the rider in', () => {
    const racers = at(1900, 2000, 1897, 1894)
    expect(mark(racers, 10, () => 1)[0]!.chase!.works).toBe(true)
  })
})

describe('giving up', () => {
  const chasing = (gap: number) => mark(behind(gap), 100)
  const later = (racers: Racer[], gap: number, t: number) =>
    mark(move(racers, 2000, 2000 - gap, 1997 - gap, 1994 - gap), t)

  it('is at once over 170 m', () => {
    expect(gaveUp(chasing(170))).toBe(false)
    expect(gaveUp(chasing(171))).toBe(true)
  })

  it('is after 60 s without the gap shrinking', () => {
    const start = chasing(80)
    expect(gaveUp(later(start, 79.9, 159.9))).toBe(false)
    expect(gaveUp(later(start, 79.9, 160))).toBe(true)
    expect(gaveUp(later(later(start, 70, 130), 70, 189.9))).toBe(false)
  })

  it('ends only under 100 m and shrinking', () => {
    const off = chasing(171)
    const near = later(off, 120, 110)
    expect(gaveUp(near)).toBe(true)
    expect(gaveUp(later(near, 99, 120))).toBe(false)
    // Given up for not closing at 80 m: a gap that grows stays given up, however small.
    const stalled = later(chasing(80), 80, 160)
    expect(gaveUp(later(stalled, 99, 170))).toBe(true)
    expect(gaveUp(later(stalled, 70, 170))).toBe(false)
  })

  it('does not run the clock in the neutral start', () => {
    let racers = mark(behind(80, 400), 10)
    racers = mark(racers, 100)
    expect(gaveUp(racers)).toBe(false)
  })

  it('is one gap for a group, taken at its head, through splits and merges', () => {
    const racers = chasing(171)
    const shared = (x: Racer[]) =>
      x.slice(1).map((r) => [r.chase!.gap, r.chase!.since, r.chase!.gaveUp])
    expect(new Set(shared(racers).map(String)).size).toBe(1)
    const split = mark(move(racers, 2000, 1829, 1700, 1697), 110)
    expect(split[2]!.chase!.gaveUp).toBe(true)
    const merged = mark(move(split, 2000, 1950, 1947, 1944), 120)
    expect(new Set(shared(merged).map(String)).size).toBe(1)
    expect(gaveUp(merged)).toBe(false)
  })

  it('keeps the clock running when the breakaway’s last rider changes', () => {
    let racers = mark(at(2000, 1997, 1920, 1917), 100)
    // The two clear swap places twice, and the two behind never get closer.
    racers = mark(move(racers, 1997, 2000, 1920, 1917), 130)
    expect(racers[2]!.chase!.since).toBe(100)
    racers = mark(move(racers, 2000, 1997, 1920, 1917), 160)
    expect(racers[2]!.chase!.gaveUp).toBe(true)
  })

  it('does not count a rider joining the breakaway’s tail as the gap shrinking', () => {
    let racers = mark(at(2000, 1960, 1880, 1877), 100)
    racers = mark(move(racers, 2003, 2000, 1880, 1877), 159)
    expect(racers[2]!.chase!.since).toBe(100)
    expect(racers[2]!.chase!.gap).toBeCloseTo(117)
  })

  it('counts the whole distance behind, not the way round a looped course', () => {
    expect(gaveUp(chasing(1002))).toBe(true)
  })
})

describe('riding unhelped', () => {
  const [, me, a, b] = at(2000, 1900, 1897, 1894)
  const self = { ...me!, pulls: [20, 60] }
  const others = (...turns: number[]) => turns.map((turnAt, i) => ({ ...[a!, b!][i]!, turnAt }))

  it('is when nobody else has had a turn', () => {
    expect(unhelped(self, others(10, 10), 2, 100)).toBe(true)
    expect(unhelped(self, others(10, 30), 2, 100)).toBe(false)
    expect(unhelped(self, others(10, 10), 3, 100)).toBe(false)
  })

  it('gives time to answer the latest turn, and needs someone to answer it', () => {
    expect(unhelped(self, others(10), 2, 74)).toBe(false)
    expect(unhelped(self, others(10), 2, 75)).toBe(true)
    expect(unhelped(self, [], 2, 100)).toBe(false)
  })
})

describe('what a chaser does', () => {
  const [, me, a, b] = mark(at(2000, 1900, 1897, 1894), 100)
  const group = [me!, a!, b!]
  const role = (changes: Partial<Racer> = {}, others = group, left = 5000) =>
    chasingRole({ ...me!, ...changes }, others, left, 100)

  it('works while it is willing, fresh and in company', () => {
    expect(role()).toBe('work')
    expect(role({ tired: true })).toBe('sit')
    expect(role({ letGoUntil: 101 })).toBe('sit')
    expect(role({ chase: { ...me!.chase!, works: false } })).toBe('sit')
    expect(role({}, [me!])).toBeNull()
    expect(role({ chase: null })).toBeNull()
  })

  it('needs recovered Legs to start, and only enough to carry on', () => {
    const working = { ...me!.move, kind: 'work' as const, inChase: true }
    expect(role({ legs: 0.29 })).toBe('sit')
    expect(role({ legs: 0.29, move: working })).toBe('work')
    expect(role({ legs: 0.15, move: working })).toBe('sit')
  })

  it('stops with only a rider who has had no turn, and carries on if anyone has', () => {
    const pulled = { pulls: [20, 30, 40] }
    expect(role(pulled)).toBe('sit')
    expect(role(pulled, [me!, a!, { ...b!, turnAt: 90 }])).toBe('work')
  })

  it('ends with the truce, the neutral start and the breakaway, and is off once given up', () => {
    expect(role({}, group, 1000)).toBeNull()
    expect(role({ meters: 499 })).toBeNull()
    expect(role({ chase: { ...me!.chase!, gone: 99 } })).toBeNull()
    expect(role({ chase: { ...me!.chase!, gaveUp: true } }, [me!])).toBe('off')
  })
})

describe('news of the chase', () => {
  const [, me, a, b] = mark(at(2000, 1900, 1897, 1894), 100)
  const group = (working: boolean) => [me!, { ...a!, move: { ...a!.move, inChase: working } }, b!]

  it('is not changed by a lull of under 10 seconds in the work', () => {
    const working = chaseNews(me!, group(true), 5000, 130)
    expect(working).toMatchObject({ state: 'working', at: 130 })
    const lull = chaseNews({ ...me!, chaseNews: working }, group(false), 5000, 139)
    expect(lull).toMatchObject({ state: 'working', at: 130 })
    const over = chaseNews({ ...me!, chaseNews: lull }, group(false), 5000, 140)
    expect(over).toMatchObject({ state: 'refusing', at: 140 })
  })

  it('holds what it has said for 10 seconds', () => {
    const said = chaseNews(me!, group(false), 5000, 130)
    const soon = chaseNews({ ...me!, chaseNews: said }, group(true), 5000, 139)
    expect(soon).toMatchObject({ state: 'refusing', at: 130 })
    const later = chaseNews({ ...me!, chaseNews: soon }, group(true), 5000, 140)
    expect(later).toMatchObject({ state: 'working', at: 140 })
  })

  it('keeps the names it said while others come and go', () => {
    const said = chaseNews(me!, group(true), 5000, 130)
    const both = group(true).map((x) => ({ ...x, move: { ...x.move, inChase: true } }))
    expect(chaseNews({ ...me!, chaseNews: said }, both, 5000, 132)!.names).toEqual([a!.name])
  })
})
