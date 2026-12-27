import { callout, leaderboard } from './raceDisplay'
import { createRace } from './raceSim'

const order = Array.from({ length: 10 }, (_, i) => ({ id: `rider-${i + 1}` }))
const places = (id: string, field = order) => leaderboard(field, id).map((x) => x.place)

describe('leaderboard', () => {
  it('shows everyone in a field of four', () => {
    expect(places('rider-4', order.slice(0, 4))).toEqual([1, 2, 3, 4])
  })

  it('keeps the leader, the rider and those nearest in a field of ten', () => {
    expect(places('rider-1')).toEqual([1, 2, 3, 4, 5])
    expect(places('rider-3')).toEqual([1, 2, 3, 4, 5])
    expect(places('rider-7')).toEqual([1, 5, 6, 7, 8])
    expect(places('rider-10')).toEqual([1, 7, 8, 9, 10])
  })

  it('pairs each place with its own rider', () => {
    expect(leaderboard(order, 'rider-7').map((x) => x.racer.id)).toEqual([
      'rider-1',
      'rider-5',
      'rider-6',
      'rider-7',
      'rider-8',
    ])
  })
})

describe('what a partner says', () => {
  const race = createRace(1e5, 1)
  const npc = race.racers[1]!
  const say = (state: 'working' | 'refusing' | 'done', t = 101, gap = 3.4) =>
    callout({
      ...race,
      t,
      racers: [
        { ...race.racers[0]!, meters: 1000 },
        { ...npc, meters: 1000 - gap, deal: { state, at: 100 } },
      ],
    })

  it('names each change, for a few seconds, to a rider who is with them', () => {
    expect(say('working')).toBe(`${npc.name} is working with you`)
    expect(say('refusing')).toBe(`${npc.name} won't pull`)
    expect(say('done')).toBe(`${npc.name} stops helping`)
    expect(say('working', 105)).toBeNull()
    expect(say('working', 101, 40)).toBeNull()
  })

  it('gives way only to a newer move', () => {
    const attacked = (from: number) =>
      callout({
        ...race,
        t: 101,
        racers: [
          { ...race.racers[0]!, meters: 1000 },
          {
            ...npc,
            meters: 996.6,
            deal: { state: 'working', at: 100 },
            move: { kind: 'attack', from, least: from, until: 130, effort: 1.5 },
          },
        ],
      })
    expect(attacked(99)).toBe(`${npc.name} is working with you`)
    expect(attacked(100.5)).toBe(`${npc.name} attacks!`)
  })
})

describe('the answer to the rider’s Attack', () => {
  const race = createRace(1e5, 1)
  const npcs = race.racers.slice(1, 4)
  const names = npcs.map((x) => x.name)
  type Told = { t?: number; endedAt?: number; unanswered?: boolean; covering?: number[] }
  const say = (
    going: (boolean | null)[],
    { t = 104, endedAt, unanswered, covering = [] }: Told = {},
  ) =>
    callout({
      ...race,
      t,
      racers: [
        {
          ...race.racers[0]!,
          attack: {
            since: 100,
            easedSince: null,
            endedAt: endedAt ?? null,
            unanswered,
            answers: going.map((g, i) => ({ id: npcs[i]!.id, at: 101 + i, going: g })),
          },
        },
        ...npcs.map((x, i) =>
          covering.includes(i)
            ? { ...x, move: { ...x.move, kind: 'cover' as const, target: 'dog' } }
            : x,
        ),
      ],
    })

  it('says who goes with the rider’s Attack, once everyone has decided', () => {
    const [a, b] = names
    expect(say([true, false, null])).toBeNull()
    expect(say([false, true, false])).toBe(`${b} goes with you`)
    expect(say([true, true, false])).toBe(`${a} and ${b} go with you`)
    expect(say([true, true, true])).toBe('3 rivals go with you')
    expect(say([false, false, false])).toBe('Nobody goes with you')
    expect(say([false, false, false], { t: 108 })).toBeNull()
  })

  it('names only those still covering once the Attack has ended', () => {
    const endedAt = 103
    expect(say([true, true, false], { endedAt, covering: [1] })).toBe(`${names[1]} goes with you`)
    expect(say([true, true, false], { endedAt })).toBeNull()
    expect(say([false, false, false], { endedAt })).toBe('Nobody goes with you')
  })

  it('does not say nobody goes when someone asked never answered', () => {
    expect(say([false, false], { unanswered: true })).toBeNull()
    expect(say([false, false], { unanswered: true, endedAt: 103 })).toBeNull()
  })
})
