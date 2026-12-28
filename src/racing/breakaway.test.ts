import { freeloaded, markBreakaway, nextDeal } from './breakaway'
import { createRace, type Racer } from './raceSim'

/** Four riders at these distances, in order. */
const at = (...meters: number[]): Racer[] =>
  createRace(1e5, 1).racers.map((x, i) => ({ ...x, meters: meters[i]!, effort: 1 }))
const flags = (racers: Racer[]) => racers.map((x) => x.inBreakaway)

describe('who is in a breakaway', () => {
  it('needs 25 m to form, and lasts until the others are back in draft range', () => {
    expect(flags(markBreakaway(at(1020, 1017, 996, 993), 10))).toEqual([false, false, false, false])
    const formed = markBreakaway(at(1030, 1027, 1000, 997), 10)
    expect(flags(formed)).toEqual([true, true, false, false])
    const closing = formed.map((x, i) => (i < 2 ? x : { ...x, meters: x.meters + 13 }))
    expect(flags(markBreakaway(closing, 11))).toEqual([true, true, false, false])
    const caught = formed.map((x, i) => (i < 2 ? x : { ...x, meters: x.meters + 15 }))
    expect(flags(markBreakaway(caught, 11))).toEqual([false, false, false, false])
  })

  it('is at most half of those still racing', () => {
    expect(flags(markBreakaway(at(1030, 1027, 1024, 900), 10))).toEqual([
      false,
      false,
      false,
      false,
    ])
  })

  it('survives a Spill behind', () => {
    const racers = at(1030, 1027, 900, 800)
    racers[3] = { ...racers[3]!, aside: true }
    expect(flags(markBreakaway(racers, 10))).toEqual([true, true, false, false])
  })

  it('counts 5 seconds at the head as a turn, for the head only', () => {
    let racers = markBreakaway(at(1030, 1027, 900, 897), 10)
    racers = markBreakaway(racers, 14.9)
    expect(racers.map((x) => x.turnAt).slice(0, 2)).toEqual([10, 10])
    racers = markBreakaway(racers, 15)
    expect(racers.map((x) => x.turnAt).slice(0, 2)).toEqual([15, 10])
  })

  it('counts no turn for coasting at the head, except down a descent over 2%', () => {
    const turnAt = (effort: number, slope: number) => {
      const front = at(1030, 1027, 900, 897).map((x, i) => (i === 0 ? { ...x, effort } : x))
      return markBreakaway(
        markBreakaway(front, 10, () => slope),
        15,
        () => slope,
      )[0]!.turnAt
    }
    expect(turnAt(0.69, 0)).toBe(10)
    expect(turnAt(0.7, 0)).toBe(15)
    expect(turnAt(0, -0.02)).toBe(10)
    expect(turnAt(0, -0.021)).toBe(15)
  })

  it('keeps a deal and its turns through a regroup of up to 10 s', () => {
    const formed = markBreakaway(at(1030, 1027, 900, 897), 10)
    const deal = { state: 'refusing' as const, at: 8 }
    formed[1] = { ...formed[1]!, pulls: [9], deal }
    const meters = (racers: Racer[], partner: number) =>
      racers.map((x, i) => (i === 1 ? { ...x, meters: partner } : x))
    const after = (seconds: number) => {
      const split = markBreakaway(meters(formed, 950), 20)
      // Still apart on the next step, which must not restart the clock.
      const apart = markBreakaway(split, 25)
      return markBreakaway(meters(apart, 1027), 20 + seconds)[1]!
    }
    expect([after(10).deal, after(10).pulls]).toEqual([deal, [9]])
    expect([after(10.1).deal, after(10.1).pulls]).toEqual([null, []])
  })

  it('clears the records of a rider who drops out', () => {
    const formed = markBreakaway(at(1030, 1027, 900, 897), 10)
    formed[1] = { ...formed[1]!, pulls: [11], deal: { state: 'working', at: 10 } }
    const split = formed.map((x, i) => (i === 1 ? { ...x, meters: 950 } : x))
    const gone = markBreakaway(split, 20)[1]!
    expect([gone.pulls, gone.deal]).toEqual([[], null])
  })
})

describe('sitting on', () => {
  const [me, partner] = at(1030, 1027, 900, 897)
  it('is spotted after that many turns with none back, and forgiven after one', () => {
    const self = { ...me!, pulls: [20, 60] }
    expect(freeloaded(self, [{ ...partner!, turnAt: 10 }], 2, 100)).toBe(true)
    expect(freeloaded(self, [{ ...partner!, turnAt: 30 }], 2, 100)).toBe(false)
    expect(freeloaded(self, [{ ...partner!, turnAt: 10 }], 3, 100)).toBe(false)
  })

  it('is spotted in one partner even while another works', () => {
    const self = { ...me!, pulls: [20] }
    const partners = [
      { ...partner!, turnAt: 30 },
      { ...partner!, turnAt: 10 },
    ]
    expect(freeloaded(self, partners, 1, 100)).toBe(true)
  })

  it('gives a partner time to answer the latest turn, unless already refusing', () => {
    const self = { ...me!, pulls: [20, 60] }
    const idle = [{ ...partner!, turnAt: 10 }]
    expect(freeloaded(self, idle, 2, 74)).toBe(false)
    expect(freeloaded(self, idle, 2, 75)).toBe(true)
    expect(freeloaded({ ...self, deal: { state: 'refusing', at: 70 } }, idle, 2, 61)).toBe(true)
  })

  it('ignores a partner who has finished', () => {
    const self = { ...me!, pulls: [20] }
    expect(freeloaded(self, [{ ...partner!, turnAt: 10, finishedAt: 100 }], 1, 100)).toBe(false)
  })
})

describe('a deal', () => {
  it('changes only when its state does', () => {
    const working = nextDeal(null, true, false, 10)
    expect(working).toEqual({ state: 'working', at: 10 })
    expect(nextDeal(working, true, false, 12)).toBe(working)
    expect(nextDeal(working, true, true, 14)).toEqual({ state: 'refusing', at: 14 })
    expect(nextDeal(working, false, false, 16)).toEqual({ state: 'done', at: 16 })
    expect(nextDeal(null, false, false, 16)).toBeNull()
  })
})

describe('turns in a chase', () => {
  /** One away, the rider and two NPCs behind it. */
  const chase = () => at(1900, 2000, 1897, 1894)
  const move = (kind: 'sit' | 'work') => ({ kind, from: 0, least: 0, until: 0, effort: 1 })
  const headTurn = (racers: Racer[]) =>
    markBreakaway(markBreakaway(racers, 10), 15).map((x) => x.turnAt)

  it('counts the rider’s pedaling at its head, as in a breakaway', () => {
    expect(headTurn(chase())[0]).toBe(15)
    expect(headTurn(chase().map((x) => ({ ...x, effort: 0.5 })))[0]).toBe(0)
  })

  it('counts an NPC only on a work move, however hard it rides', () => {
    const npc = (kind: 'sit' | 'work') =>
      at(1897, 2000, 1900, 1894).map((x, i) => (i === 2 ? { ...x, move: move(kind) } : x))
    expect(headTurn(npc('sit'))[2]).toBe(0)
    expect(headTurn(npc('work'))[2]).toBe(15)
  })

  it('forgets breakaway turns when a rider is dropped into it, then keeps its chase turns', () => {
    const together = markBreakaway(at(1030, 1027, 900, 897), 10)
    together[1] = { ...together[1]!, pulls: [9] }
    const dropped = markBreakaway(
      together.map((x, i) => (i === 1 ? { ...x, meters: 903 } : x)),
      20,
    )
    expect(dropped[1]!.pulls).toEqual([])
    dropped[1] = { ...dropped[1]!, pulls: [21] }
    expect(markBreakaway(dropped, 22)[1]!.pulls).toEqual([21])
  })
})
