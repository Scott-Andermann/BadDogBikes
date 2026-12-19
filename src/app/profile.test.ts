import { describe, expect, it } from 'vitest'
import type { ChallengeResult } from '../game/ledger'
import { applyRide, applyRouteRide, equip, newProfile, pickOffer, restoreProfile, setRiderKg, type RouteResult } from './profile'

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

describe('Route Rides', () => {
  const ride = (over: Partial<RouteResult> = {}): RouteResult => ({ routeId: 'route-hill', minutesRidden: 12, finishSeconds: 600, lengthMeters: 4000, climbMeters: 150, ...over })
  const day = '2026-12-14'

  it('an old save loads with default weight and no best times; unusable saved values fall back', () => {
    expect(restoreProfile({ rep: 10 })).toMatchObject({ riderKg: 75, routeBests: {} })
    expect(restoreProfile({ riderKg: 'heavy', routeBests: [] } as never)).toMatchObject({ riderKg: 75, routeBests: {} })
    expect(restoreProfile({ riderKg: 82, routeBests: { good: 600, zero: 0, text: 'fast', nan: NaN } as never })).toMatchObject({ riderKg: 82, routeBests: { good: 600 } })
  })

  it('keeps rider weight between 35 and 180 kg', () => {
    expect(setRiderKg(newProfile(), 20).riderKg).toBe(35)
    expect(setRiderKg(newProfile(), 500).riderKg).toBe(180)
    expect(setRiderKg(newProfile(), 82).riderKg).toBe(82)
    const p = newProfile()
    expect(setRiderKg(p, NaN)).toBe(p)
  })

  it('a first finish sets the best without the best-time bonus', () => {
    const { profile, report } = applyRouteRide(newProfile(), ride(), day)
    expect(profile.routeBests).toEqual({ 'route-hill': 600 })
    expect(report).toMatchObject({ previousBest: null, isBest: true })
    expect(report.rep.routeRep).toBe(4 * 5 + 150 * 0.5)
  })

  it('a faster finish earns the 50 Rep bonus; a slower one keeps the old best', () => {
    const first = applyRouteRide(newProfile(), ride(), day).profile
    const faster = applyRouteRide(first, ride({ finishSeconds: 590 }), day)
    expect(faster.profile.routeBests['route-hill']).toBe(590)
    expect(faster.report).toMatchObject({ previousBest: 600, isBest: true })
    expect(faster.report.rep.routeRep).toBe(95 + 50)

    const slower = applyRouteRide(first, ride({ finishSeconds: 650 }), day)
    expect(slower.profile.routeBests['route-hill']).toBe(600)
    expect(slower.report).toMatchObject({ previousBest: 600, isBest: false })
    expect(slower.report.rep.routeRep).toBe(95)

    expect(applyRouteRide(first, ride({ finishSeconds: 600 }), day).report.isBest).toBe(false)
  })

  it('a Forfeit changes no best and earns no route Rep, but keeps riding Rep', () => {
    const first = applyRouteRide(newProfile(), ride(), day).profile
    const { profile, report } = applyRouteRide(first, ride({ finishSeconds: null, minutesRidden: 12 }), day)
    expect(profile.routeBests).toEqual({ 'route-hill': 600 })
    expect(report.rep.routeRep).toBe(0)
    expect(report.rep.ridingRep).toBe(24)
    expect(report.isBest).toBe(false)
    expect(profile.rep).toBe(first.rep + report.rep.total)
  })

  it('counts the Ride, extends the Chain and grants Offers like any Ride, and leaves Depths alone', () => {
    const start = { ...newProfile(), rep: 450 }
    const { profile, report } = applyRouteRide(start, ride({ minutesRidden: 25 }), day)
    expect(profile.rideCount).toBe(1)
    expect(profile.chain).toEqual({ length: 1, lastRideDay: day })
    expect(report).toMatchObject({ chainAfter: 1, chainBonusEligible: true, qualifying: true, repBefore: 450 })
    expect(report.rep.chainRep).toBe(25)
    expect(report.newOffers.map((o) => o.rank)).toEqual([2])
    expect(profile.pendingOffers).toEqual(report.newOffers)
    expect(profile.depths).toEqual(start.depths)
  })
})
