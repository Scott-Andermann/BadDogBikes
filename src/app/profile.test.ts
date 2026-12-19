import { describe, expect, it } from 'vitest'
import type { ChallengeResult } from '../game/ledger'
import { applyRace, applyRide, equip, newProfile, pickOffer, restoreProfile } from './profile'

const rec = (over: Partial<ChallengeResult>): ChallengeResult => ({
  grade: 'Cyan', streak: 1, passed: true, raceWon: false, isBoss: false, shieldUsed: false, bumped: false, bonusRep: 0, repMultiplier: 1, ...over,
})
const bossWin = rec({ grade: 'Gold', streak: 3, raceWon: true, isBoss: true })

describe('applying a finished Ride', () => {
  it('a Boss win adds Depth and Boss Rep; a Forfeit keeps earned Rep but adds no Depth', () => {
    const start = newProfile()
    const won = applyRide(start, { type: 'Threshold' as const, records: [rec({}), bossWin], minutesRidden: 45, forfeited: false }, '2026-12-14')
    expect(won.profile.depths.Threshold).toBe(2)
    expect(won.report.rep.bossRep).toBe(200)

    const quit = applyRide(start, { type: 'Threshold' as const, records: [rec({}), bossWin], minutesRidden: 45, forfeited: true }, '2026-12-14')
    expect(quit.profile.depths.Threshold).toBe(1)
    expect(quit.report.rep.bossRep).toBe(0)
    expect(quit.profile.rep).toBeGreaterThan(0)
  })

  it('grants one Offer per Rank crossed, with no item repeated across Offers', () => {
    const start = { ...newProfile(), rep: 400 }
    // Enough Rep to cross Rank 2 (500) and Rank 3 (1,500).
    const records = Array.from({ length: 12 }, (_, i) => rec({ grade: 'Gold', streak: i + 1 }))
    const { profile, report } = applyRide(start, { type: 'Threshold' as const, records, minutesRidden: 60, forfeited: false }, '2026-12-14')
    expect(report.newOffers.map((o) => o.rank)).toEqual([2, 3])
    const offered = profile.pendingOffers.flatMap((o) => o.itemIds)
    expect(new Set(offered).size).toBe(offered.length)
    for (const id of offered) expect(start.owned).not.toContain(id)
  })

  it('a short Ride earns Riding Rep but does not extend the Chain', () => {
    const { profile, report } = applyRide(newProfile(), { type: 'Threshold' as const, records: [], minutesRidden: 10, forfeited: true }, '2026-12-14')
    expect(report.rep.ridingRep).toBe(20)
    expect(profile.chain.length).toBe(0)
  })

  it('applies the equipped Rig: Hustle multiplies Rep and the Dalmatian doubles Chain Rep', () => {
    const plain = { ...newProfile(), owned: [...newProfile().owned, 'dalmatian'] }
    const hustler = equip(equip(plain, 'dog', 'dalmatian'), 'bike', 'paper-fixie') // hustle 2 + 2 = 4
    const ride = { type: 'Threshold' as const, records: [], minutesRidden: 50, forfeited: false }
    const a = applyRide(plain, ride, '2026-12-14').report.rep
    const b = applyRide(hustler, ride, '2026-12-14').report.rep
    expect(a.chainRep).toBe(25)
    expect(b.chainRep).toBe(50)
    expect(b.total).toBe(Math.round((100 + 50) * 1.08))
  })
})

describe('Depth per Region', () => {
  it('a Blue Hour Boss win deepens only Blue Hour', () => {
    const { profile } = applyRide(newProfile(), { type: 'Endurance', records: [bossWin], minutesRidden: 60, forfeited: false }, '2026-12-14')
    expect(profile.depths).toEqual({ Threshold: 1, Endurance: 2 })
  })

  it('keeps the Depth from a save made before Regions, and from one made after', () => {
    expect(restoreProfile({ rep: 900, depth: 4 })).toMatchObject({ rep: 900, depths: { Threshold: 4, Endurance: 1 } })
    expect(restoreProfile({ depths: { Threshold: 2, Endurance: 3 } }).depths).toEqual({ Threshold: 2, Endurance: 3 })
  })
})

describe('offers and equipping', () => {
  it('picking adds only an offered item, once, and clears that Offer', () => {
    const p = { ...newProfile(), pendingOffers: [{ rank: 2, itemIds: ['comet-tail', 'racing-cap', 'canal-tourer'] }] }
    expect(pickOffer(p, 2, 'violet-aero')).toBe(p)
    const picked = pickOffer(p, 2, 'comet-tail')
    expect(picked.owned).toContain('comet-tail')
    expect(picked.pendingOffers).toEqual([])
  })

  it('refuses unowned items, wrong slots, and an empty bike or dog slot', () => {
    const p = newProfile()
    expect(equip(p, 'bike', 'violet-aero')).toBe(p)
    expect(equip(p, 'head', 'paper-fixie')).toBe(p)
    expect(equip(p, 'bike', null)).toBe(p)
    expect(equip(p, 'neck', null).rig.neck).toBeNull()
  })
})

describe('applying a Race', () => {
  const race = { track: 'furnace' as const, laps: 3, finished: true, place: 2, seconds: 25 * 60, cardsPlayed: 0, standings: [] }

  it('pays the place per lap, the minutes and the Chain, and leaves Depth alone', () => {
    const { profile, report } = applyRace(newProfile(), race, '2026-12-14')
    expect(report.rep).toMatchObject({ raceRep: 120, ridingRep: 50, chainRep: 25 })
    expect(profile.rep).toBe(report.rep.total)
    expect(profile.chain).toEqual({ length: 1, lastRideDay: '2026-12-14' })
    expect(profile.depths).toEqual(newProfile().depths)
  })

  it('pays only for riding after quitting, even from the front', () => {
    const { report } = applyRace(newProfile(), { ...race, finished: false, place: 1, seconds: 10 * 60 }, '2026-12-14')
    expect(report.rep).toMatchObject({ raceRep: 0, ridingRep: 20, chainRep: 0 })
  })
})
