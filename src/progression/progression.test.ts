import { budgetProblems, catalog, item } from './catalog'
import { rigEffects, rigStats, type Rig } from './rig'
import { chainBreaksAfter, currentChain, updateChain } from './chain'
import { calculateRep } from './rep'
import { makeOffer, rankForRep, ranksCrossed, repForRank, unlockRank } from './club'

const rig = (over: Partial<Rig> = {}): Rig => ({
  dog: 'terrier', bike: 'coral-bmx', head: null, neck: null, trail: null, ...over,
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
  it('sums every equipped item', () => {
    // Terrier burst 2, Coral BMX burst 3 grit 1, Neon Goggles burst 1, Bell Collar hustle 1
    const stats = rigStats(rig({ head: 'neon-goggles', neck: 'bell-collar' }))
    expect(stats).toEqual({ burst: 6, lungs: 0, grit: 1, nose: 0, hustle: 1 })
  })

  it('clamps at 0 and 10', () => {
    // Whippet lungs 2 + Moonline lungs 6 grit -3 + Supernova lungs 3 → lungs 11, grit -3
    const stats = rigStats(rig({ dog: 'whippet', bike: 'moonline-hyper', trail: 'supernova-trail' }))
    expect(stats.lungs).toBe(10)
    expect(stats.grit).toBe(0)
  })

  it('turns stat points into effects at the documented thresholds', () => {
    const base = { burst: 0, lungs: 0, grit: 0, nose: 0, hustle: 0 }
    expect(rigEffects({ ...base, lungs: 3 }).shortcutsPerChallenge).toBe(1)
    expect(rigEffects({ ...base, lungs: 4 }).shortcutsPerChallenge).toBe(2)
    expect(rigEffects({ ...base, lungs: 8 }).shortcutsPerChallenge).toBe(3)
    expect(rigEffects({ ...base, grit: 4 }).shields).toBe(0)
    expect(rigEffects({ ...base, grit: 5 }).shields).toBe(1)
    expect(rigEffects({ ...base, burst: 10 }).burstMultiplier).toBeCloseTo(1.5)
    expect(rigEffects({ ...base, nose: 10 }).noseChance).toBeCloseTo(0.3)
    expect(rigEffects({ ...base, hustle: 10 }).hustleMultiplier).toBeCloseTo(1.2)
  })
})

describe('chain', () => {
  const start = { length: 0, lastRideDay: null }

  it('one rest day keeps the Chain growing, two rest days reset it', () => {
    const mon = updateChain(start, '2026-12-14', true).chain
    const wed = updateChain(mon, '2026-12-16', true).chain
    expect(wed.length).toBe(2)
    const sat = updateChain(wed, '2026-12-19', true).chain
    expect(sat.length).toBe(1)
  })

  it('a second Ride on the same day earns no bonus and no length', () => {
    const first = updateChain(start, '2026-12-14', true)
    const second = updateChain(first.chain, '2026-12-14', true)
    expect(first.bonusEligible).toBe(true)
    expect(second.bonusEligible).toBe(false)
    expect(second.chain.length).toBe(1)
  })

  it('a non-qualifying Ride changes nothing', () => {
    const mon = updateChain(start, '2026-12-14', true).chain
    const tue = updateChain(mon, '2026-12-15', false)
    expect(tue.chain).toEqual(mon)
    expect(tue.bonusEligible).toBe(false)
  })

  it('reports a broken Chain as 0 and says the last day it can be saved', () => {
    const mon = updateChain(start, '2026-12-14', true).chain
    expect(currentChain(mon, '2026-12-16')).toBe(1)
    expect(currentChain(mon, '2026-12-17')).toBe(0)
    expect(chainBreaksAfter(mon)).toBe('2026-12-16')
  })

  it('crosses month boundaries', () => {
    const nov30 = updateChain(start, '2026-11-30', true).chain
    expect(updateChain(nov30, '2026-12-02', true).chain.length).toBe(2)
  })
})

describe('rep', () => {
  const base = { minutesRidden: 0, bossDepth: null, chainLength: 0, chainBonusEligible: false, hustleMultiplier: 1 }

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

  it('adds riding, Boss and Chain Rep, then applies Hustle to the total', () => {
    const rep = calculateRep({
      challenges: [],
      minutesRidden: 30, // 60
      bossDepth: 2, // 400
      chainLength: 14, // capped 250
      chainBonusEligible: true,
      hustleMultiplier: 1.1,
    })
    expect(rep.ridingRep).toBe(60)
    expect(rep.bossRep).toBe(400)
    expect(rep.chainRep).toBe(250)
    expect(rep.total).toBe(781) // 710 × 1.1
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
      expect(item(id).slot).not.toBe('dog')
    }
    expect(makeOffer(4, owned, 42)).toEqual(offer)
  })

  it('offers Dogs every fifth Rank', () => {
    const offer = makeOffer(5, owned, 7)
    expect(offer).toHaveLength(3)
    for (const id of offer) expect(item(id).slot).toBe('dog')
  })

  // The Kennel promises this Rank on every locked item, so it has to agree with what Offers really draw from.
  it('names the first Rank whose Offer can hold each item', () => {
    const wrong = catalog.filter((i) => i.tier > 0).filter((entry) => {
      const owned = catalog.filter((i) => i.id !== entry.id && (i.slot === 'dog') === (entry.slot === 'dog')).map((i) => i.id)
      const first = Array.from({ length: 19 }, (_, i) => i + 2).find((rank) => makeOffer(rank, owned, 1).includes(entry.id))
      return unlockRank(entry) !== first
    })
    expect(wrong.map((i) => i.id)).toEqual([])
  })

  it('always includes the slot the rider owns the fewest of', () => {
    // Own every Tier 1 bike, head and neck: trail (2 owned) becomes the thinnest slot.
    // Rank 6 draws from 8 Tier 2 items (only 2 trails) plus the 2 Tier 1 trails.
    const lopsided = [...owned, 'tangerine-trials', 'canal-tourer', 'cat-ear-helmet', 'racing-cap', 'studded-collar', 'silk-scarf']
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const slots = makeOffer(6, lopsided, seed).map((id) => item(id).slot)
      expect(slots).toContain('trail')
    }
  })

  it('offers what remains when the pool is nearly empty, and nothing when it is empty', () => {
    // Rank 25 is a Legend Rank: any unowned item, never a Dog-only Offer.
    const everything = catalog.map((i) => i.id)
    const oneLeft = everything.filter((id) => id !== 'rainbow-wake')
    expect(makeOffer(25, oneLeft, 1)).toEqual(['rainbow-wake'])
    expect(makeOffer(25, everything, 1)).toEqual([])
  })
})
