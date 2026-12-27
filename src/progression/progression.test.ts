import { budgetProblems, catalog, item } from './catalog'
import { raceTraits, rigStats, type Rig } from './rig'
import {
  changeChainGoal,
  currentChain,
  emptyChain,
  restoreChain,
  updateChain,
  type Chain,
} from './chain'
import { calculateRep } from './rep'
import { makeOffer, rankForRep, ranksCrossed, repForRank, unlockRank } from './club'

const rig = (over: Partial<Rig> = {}): Rig => ({
  dog: 'terrier',
  move: 'alley-backflip',
  bike: 'coral-bmx',
  head: null,
  neck: null,
  trail: null,
  ...over,
})

describe('catalog', () => {
  it('every item fits its tier budget', () => {
    const broken = catalog
      .map((entry) => ({ id: entry.id, problems: budgetProblems(entry) }))
      .filter((entry) => entry.problems.length > 0)
    expect(broken).toEqual([])
  })
})

describe('rig stats', () => {
  it('starts every rider at level 3, whatever starter items they wear', () => {
    const level3 = { cornering: 3, braking: 3, cards: 3, aero: 3, drafting: 3, wake: 3 }
    for (const entry of catalog.filter((i) => i.tier === 0))
      expect(rigStats(rig({ [entry.slot]: entry.id }))).toEqual(level3)
  })

  it('adds every equipped item to the starting level', () => {
    // Tangerine Trials cornering 2 braking 2 aero -1, Racing Cap aero 1 drafting 1, Medal cards 3 braking 2 wake -1
    const stats = rigStats(rig({ bike: 'tangerine-trials', head: 'racing-cap', neck: 'medal' }))
    expect(stats).toEqual({ cornering: 5, braking: 7, cards: 6, aero: 3, drafting: 4, wake: 2 })
  })

  it('clamps stats at 0 and 10', () => {
    // Moonline aero 7 wake 6 braking -3, Halo wake 4 aero 2 cards -2, Champion Sash cards 4 drafting 2 braking -2, Supernova aero 4 cards 2 cornering -2
    const stats = rigStats(
      rig({
        bike: 'moonline-hyper',
        head: 'halo-helmet',
        neck: 'champion-sash',
        trail: 'supernova-trail',
      }),
    )
    expect(stats).toMatchObject({ aero: 10, braking: 0, wake: 10 })
  })

  it('is worth what the design says at both ends, in the right direction', () => {
    const all = (n: number) =>
      raceTraits({ cornering: n, braking: n, cards: n, aero: n, drafting: n, wake: n })
    const close = (want: object) =>
      Object.fromEntries(Object.entries(want).map(([k, v]) => [k, expect.closeTo(v as number, 6)]))
    expect(all(0)).toEqual(
      close({
        corner: 1,
        brakeSlope: 0.1,
        cardSeconds: 60,
        drag: 1,
        saving: 0.3,
        lineSaving: 0.38,
        wake: 1,
      }),
    )
    expect(all(10)).toEqual(
      close({
        corner: 1.1,
        brakeSlope: 0.15,
        cardSeconds: 40,
        drag: 0.9,
        saving: 0.36,
        lineSaving: 0.45,
        wake: 0.6,
      }),
    )
  })

  it('reads each trait from its own stat', () => {
    const stats = { cornering: 1, braking: 2, cards: 3, aero: 4, drafting: 5, wake: 6 }
    const t = raceTraits(stats)
    expect(
      [t.corner, t.brakeSlope, t.cardSeconds, t.drag, t.saving, t.wake].map((n) =>
        Number(n.toFixed(4)),
      ),
    ).toEqual([1.01, 0.11, 54, 0.96, 0.33, 0.76])
  })
})

describe('chain', () => {
  const rideOn = (chain: Chain, days: string[], goal: number) =>
    days.reduce((c, day) => updateChain(c, day, true, goal).chain, chain)
  // 2026-12-14 is a Monday.

  it('riding Monday, Wednesday and Friday keeps a 3-day Chain over the weekend', () => {
    const chain = rideOn(
      emptyChain,
      [
        '2026-12-14',
        '2026-12-16',
        '2026-12-18',
        '2026-12-21',
        '2026-12-23',
        '2026-12-25',
        '2026-12-28',
      ],
      3,
    )
    expect(chain.length).toBe(7)
  })

  it('breaks once a full week ends below the goal, not before', () => {
    const short = rideOn(emptyChain, ['2026-12-14', '2026-12-21', '2026-12-22'], 3) // 2 of 3 in the second week
    expect(currentChain(short, '2026-12-27')).toBe(3)
    expect(currentChain(short, '2026-12-28')).toBe(0)
    expect(rideOn(short, ['2026-12-28'], 3).length).toBe(1)
  })

  it('breaks after a whole week off, even when the week before met the goal', () => {
    const chain = rideOn(emptyChain, ['2026-12-14'], 1)
    expect(currentChain(chain, '2026-12-27')).toBe(1)
    expect(currentChain(chain, '2026-12-28')).toBe(0)
  })

  it('a Chain started on a Sunday survives its short first week', () => {
    expect(rideOn(emptyChain, ['2026-12-20', '2026-12-22'], 5).length).toBe(2)
  })

  it('lowering the goal saves this week but not one already missed; raising it waits a week', () => {
    const second = rideOn(emptyChain, ['2026-12-14', '2026-12-21'], 3)
    expect(currentChain(changeChainGoal(second, 1, '2026-12-27'), '2026-12-28')).toBe(2)
    expect(currentChain(changeChainGoal(second, 1, '2026-12-28'), '2026-12-28')).toBe(0)
    const easy = rideOn(emptyChain, ['2026-12-14', '2026-12-21'], 1)
    expect(currentChain(changeChainGoal(easy, 7, '2026-12-27'), '2026-12-28')).toBe(2)
  })

  it('a second Ride on the same day, or one under 20 minutes, adds nothing', () => {
    const first = updateChain(emptyChain, '2026-12-14', true, 3)
    expect(first.bonusEligible).toBe(true)
    expect(updateChain(first.chain, '2026-12-14', true, 3)).toEqual({
      chain: first.chain,
      bonusEligible: false,
    })
    expect(updateChain(first.chain, '2026-12-15', false, 3)).toEqual({
      chain: first.chain,
      bonusEligible: false,
    })
  })

  it('a Chain saved before weekly goals carries on', () => {
    const old = restoreChain({ length: 6, lastRideDay: '2026-12-20' })
    expect(rideOn(old, ['2026-12-21'], 3).length).toBe(7)
  })
})

describe('rep', () => {
  const base = { minutesRidden: 0, bossDepth: null, chainLength: 0, chainBonusEligible: false }

  it('scales each Challenge by Grade and the Streak after it, capped at 2x', () => {
    const rep = calculateRep({
      ...base,
      challenges: [
        { grade: 'Cyan', streak: 1 }, // 25 × 1.1 = 27.5 → 28
        { grade: 'Gold', streak: 12 }, // 100 × 2.0 = 200
        { grade: 'Grey', streak: 0 }, // 10
      ],
    })
    expect(rep.challengeRep).toBe(238)
  })

  it('adds riding, Boss and Chain Rep', () => {
    const rep = calculateRep({
      challenges: [],
      minutesRidden: 30, // 60
      bossDepth: 2, // 400
      chainLength: 14, // capped 250
      chainBonusEligible: true,
    })
    expect(rep.ridingRep).toBe(60)
    expect(rep.bossRep).toBe(400)
    expect(rep.chainRep).toBe(250)
    expect(rep.total).toBe(710)
  })

  it('gives no Chain Rep when the Ride is not the first qualifying one today', () => {
    const rep = calculateRep({ ...base, challenges: [], chainLength: 4, chainBonusEligible: false })
    expect(rep.chainRep).toBe(0)
  })
})

describe('club ranks', () => {
  it('follows 250·r·(r−1) up to Rank 20, then a Legend Rank every 15,000', () => {
    expect(repForRank(2)).toBe(500)
    expect(repForRank(10)).toBe(22_500)
    expect(repForRank(20)).toBe(95_000)
    expect(repForRank(22)).toBe(125_000)
    expect(rankForRep(499)).toBe(1)
    expect(rankForRep(500)).toBe(2)
    expect(rankForRep(22_499)).toBe(9)
    expect(rankForRep(109_999)).toBe(20)
    expect(rankForRep(110_000)).toBe(21)
  })

  it('lists every Rank a single Ride crosses', () => {
    expect(ranksCrossed(400, 1_600)).toEqual([2, 3])
    expect(ranksCrossed(600, 900)).toEqual([])
  })

  const owned = catalog.filter((i) => i.tier === 0).map((i) => i.id)

  it('offers 3 unowned items from unlocked tiers, deterministically', () => {
    const offer = makeOffer(4, owned, 42)
    expect(offer).toHaveLength(3)
    for (const id of offer) {
      expect(owned).not.toContain(id)
      expect(item(id).tier).toBe(1)
      expect(item(id).slot).not.toBe('move')
    }
    expect(makeOffer(4, owned, 42)).toEqual(offer)
  })

  it('offers signature moves every fifth Rank', () => {
    const offer = makeOffer(5, owned, 7)
    expect(offer).toHaveLength(3)
    for (const id of offer) expect(item(id).slot).toBe('move')
  })

  // The Kennel promises this Rank on every locked item, so it has to agree with what Offers really draw from.
  it('names the first Rank whose Offer can hold each item', () => {
    const wrong = catalog
      .filter((i) => i.tier > 0)
      .filter((entry) => {
        const owned = catalog
          .filter((i) => i.id !== entry.id && (i.slot === 'move') === (entry.slot === 'move'))
          .map((i) => i.id)
        const first = Array.from({ length: 19 }, (_, i) => i + 2).find((rank) =>
          makeOffer(rank, owned, 1).includes(entry.id),
        )
        return unlockRank(entry) !== first
      })
    expect(wrong.map((i) => i.id)).toEqual([])
  })

  it('always includes the slot the rider owns the fewest of', () => {
    // Own every Tier 1 bike, head and neck: trail (2 owned) becomes the thinnest slot.
    // Rank 6 draws from 8 Tier 2 items (only 2 trails) plus the 2 Tier 1 trails.
    const lopsided = [
      ...owned,
      'tangerine-trials',
      'canal-tourer',
      'cat-ear-helmet',
      'racing-cap',
      'studded-collar',
      'silk-scarf',
    ]
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const slots = makeOffer(6, lopsided, seed).map((id) => item(id).slot)
      expect(slots).toContain('trail')
    }
  })

  it('offers what remains when the pool is nearly empty, and nothing when it is empty', () => {
    // Rank 25 is a Legend Rank: any unowned item, never a move-only Offer.
    const everything = catalog.map((i) => i.id)
    const oneLeft = everything.filter((id) => id !== 'rainbow-wake')
    expect(makeOffer(25, oneLeft, 1)).toEqual(['rainbow-wake'])
    expect(makeOffer(25, everything, 1)).toEqual([])
  })
})
