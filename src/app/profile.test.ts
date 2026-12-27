import { newLedger, resolveChallenge, type ChallengeResult } from '../game/ledger'
import { item } from '../progression/catalog'
import {
  applyRace,
  applyRampTest,
  applyRide,
  applyRouteRide,
  equip,
  ftpTestDue,
  newProfile,
  pickOffer,
  restoreProfile,
  routeBestKey,
  setFtp,
  setRiderKg,
  type Profile,
  type RouteResult,
} from './profile'
import { buildRide, type RideType } from './ridePlan'

const rec = (over: Partial<ChallengeResult>): ChallengeResult => ({
  grade: 'Cyan',
  streak: 1,
  passed: true,
  raceWon: false,
  isBoss: false,
  shieldUsed: false,
  bumped: false,
  bonusRep: 0,
  repMultiplier: 1,
  ...over,
})
const bossWin = rec({ grade: 'Gold', streak: 3, raceWon: true, isBoss: true })

describe('applying a finished Ride', () => {
  it('a Boss win adds Depth and Boss Rep; a Forfeit keeps earned Rep but adds no Depth', () => {
    const start = newProfile()
    const won = applyRide(
      start,
      {
        type: 'Threshold' as const,
        records: [rec({}), bossWin],
        repScale: 1,
        minutesRidden: 45,
        forfeited: false,
      },
      '2026-12-14',
    )
    expect(won.profile.depths.Threshold).toBe(2)
    expect(won.report.rep.bossRep).toBe(200)

    const quit = applyRide(
      start,
      {
        type: 'Threshold' as const,
        records: [rec({}), bossWin],
        repScale: 1,
        minutesRidden: 45,
        forfeited: true,
      },
      '2026-12-14',
    )
    expect(quit.profile.depths.Threshold).toBe(1)
    expect(quit.report.rep.bossRep).toBe(0)
    expect(quit.profile.rep).toBeGreaterThan(0)
  })

  it('grants one Offer per Rank crossed, with no item repeated across Offers', () => {
    const start = { ...newProfile(), rep: 400 }
    // Enough Rep to cross Rank 2 (500) and Rank 3 (1,500).
    const records = Array.from({ length: 12 }, (_, i) => rec({ grade: 'Gold', streak: i + 1 }))
    const { profile, report } = applyRide(
      start,
      { type: 'Threshold' as const, records, repScale: 1, minutesRidden: 60, forfeited: false },
      '2026-12-14',
    )
    expect(report.newOffers.map((o) => o.rank)).toEqual([2, 3])
    const offered = profile.pendingOffers.flatMap((o) => o.itemIds)
    expect(new Set(offered).size).toBe(offered.length)
    for (const id of offered) expect(start.owned).not.toContain(id)
  })

  it('a short Ride earns Riding Rep but does not extend the Chain', () => {
    const { profile, report } = applyRide(
      newProfile(),
      { type: 'Threshold' as const, records: [], repScale: 1, minutesRidden: 10, forfeited: true },
      '2026-12-14',
    )
    expect(report.rep.ridingRep).toBe(20)
    expect(profile.chain.length).toBe(0)
  })

  it('pays the same Rep whatever the stats, but Spot Spin doubles Chain Rep on any Dog', () => {
    const plain = { ...newProfile(), owned: [...newProfile().owned, 'spot-spin'] }
    const ride = {
      type: 'Threshold' as const,
      records: [],
      repScale: 1,
      minutesRidden: 50,
      forfeited: false,
    }
    const rep = (p: Profile) => applyRide(p, ride, '2026-12-14').report.rep.total
    expect(rep(plain)).toBe(125)
    expect(rep(equip(plain, 'bike', 'paper-fixie'))).toBe(125)
    expect(rep(equip(plain, 'dog', 'dalmatian'))).toBe(125)
    expect(rep(equip(plain, 'move', 'spot-spin'))).toBe(150)
  })
})

it('Avalanche earns half as much again for minutes ridden, and nothing extra for Challenges', () => {
  const start = { ...newProfile(), owned: [...newProfile().owned, 'avalanche'] }
  const ride = {
    type: 'Threshold' as const,
    records: [rec({ grade: 'Gold', streak: 0 })],
    repScale: 1,
    minutesRidden: 30,
    forfeited: false,
  }
  const { rep } = applyRide(equip(start, 'move', 'avalanche'), ride, '2026-12-14').report
  expect(rep.ridingRep).toBe(90)
  expect(rep.challengeRep).toBe(100)
})

describe('Depth per Region', () => {
  it('a Blue Hour Boss win deepens only Blue Hour', () => {
    const { profile } = applyRide(
      newProfile(),
      { type: 'Endurance', records: [bossWin], repScale: 1, minutesRidden: 60, forfeited: false },
      '2026-12-14',
    )
    expect(profile.depths).toEqual({ Threshold: 1, Endurance: 2, 'VO2 Max': 1 })
  })

  it('keeps the Depth from a save made before Regions, and from one made after', () => {
    expect(restoreProfile({ rep: 900, depth: 4 })).toMatchObject({
      rep: 900,
      depths: { Threshold: 4, Endurance: 1 },
    })
    expect(restoreProfile({ depths: { Threshold: 2, Endurance: 3 } }).depths).toEqual({
      Threshold: 2,
      Endurance: 3,
      'VO2 Max': 1,
    })
  })
})

describe('a save from when Dogs were unlocked', () => {
  const old = {
    owned: ['terrier', 'greyhound', 'coral-bmx', 'corgi', 'comet-tail'],
    rig: { dog: 'corgi', bike: 'coral-bmx', head: null, neck: null, trail: 'comet-tail' },
    pendingOffers: [{ rank: 5, itemIds: ['pug', 'husky', 'shiba'] }],
  }
  const p = restoreProfile(old as never)

  it('opens every Dog, and keeps the moves that came with the ones already earned', () => {
    expect(p.owned).toEqual(
      expect.arrayContaining([
        'saint-bernard',
        'comet-tail',
        'biscuit-hop',
        'alley-backflip',
        'ghost-sprint',
      ]),
    )
    expect(p.owned).not.toContain('moon-howl')
    expect(new Set(p.owned).size).toBe(p.owned.length)
    expect(p.rig).toEqual({ ...old.rig, move: 'biscuit-hop' })
  })

  it('turns waiting Dog Offers into their moves', () => {
    expect(p.pendingOffers).toEqual([
      { rank: 5, itemIds: ['snort-rocket', 'moon-howl', 'side-eye'] },
    ])
  })

  it('hands out no moves the second time it is read', () => {
    expect(restoreProfile(JSON.parse(JSON.stringify(p)))).toEqual(p)
    expect(restoreProfile(newProfile()).owned).toEqual(newProfile().owned)
  })
})

describe('Ramp Test and FTP', () => {
  const test = { minutesRidden: 12, ftp: 280, bestMinuteWatts: 373 }

  it('a finished Ramp Test keeps the Chain under 20 minutes, but leaves FTP for the rider to accept', () => {
    const { profile, earnings } = applyRampTest(newProfile(), test, '2026-12-14')
    expect(profile).toMatchObject({ ftp: 250, ftpSource: null, chain: { length: 1 } })
    expect(earnings.rep).toMatchObject({ ridingRep: 24, chainRep: 25 })
  })

  it('a demo Ramp Test never counts as the rider’s own: no Depth reset, bonus or tested FTP', () => {
    const start = { ...newProfile(), depths: { ...newProfile().depths, Threshold: 5 } }
    const { profile } = applyRampTest(start, { ...test, demo: true }, '2026-12-14')
    expect(profile).toMatchObject({ depths: { Threshold: 5 }, ftpTested: false, pendingOffers: [] })
  })

  it('a Ramp Test stopped before a full minute earns only its minutes', () => {
    const { profile, earnings } = applyRampTest(
      newProfile(),
      { minutesRidden: 5, ftp: null, bestMinuteWatts: null },
      '2026-12-14',
    )
    expect(profile.chain.length).toBe(0)
    expect(earnings.rep.total).toBe(10)
  })

  it('saves a new FTP with its source, and refuses one no rider has', () => {
    expect(setFtp(newProfile(), 279.6, 'tested')).toMatchObject({ ftp: 280, ftpSource: 'tested' })
    const p = newProfile()
    expect(setFtp(p, 0, 'entered')).toBe(p)
    expect(setFtp(p, NaN, 'entered')).toBe(p)
  })

  it('asks riders with older saves for their FTP, once', () => {
    expect(restoreProfile({ rep: 900, ftp: 250 }).ftpSource).toBeNull()
    expect(restoreProfile({ ftp: 230, ftpSource: 'entered' })).toMatchObject({
      ftp: 230,
      ftpSource: 'entered',
    })
  })
})

describe('offers and equipping', () => {
  it('picking adds only an offered item, once, and clears that Offer', () => {
    const p = {
      ...newProfile(),
      pendingOffers: [{ rank: 2, itemIds: ['comet-tail', 'racing-cap', 'canal-tourer'] }],
    }
    expect(pickOffer(p, 'violet-aero')).toBe(p)
    const picked = pickOffer(p, 'comet-tail')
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
  const ride = (over: Partial<RouteResult> = {}): RouteResult => ({
    routeId: 'route-hill',
    laps: 1,
    minutesRidden: 12,
    finishSeconds: 600,
    lengthMeters: 4000,
    climbMeters: 150,
    ...over,
  })
  const day = '2026-12-14'

  it('an old save loads with default weight and no best times; unusable saved values fall back', () => {
    expect(restoreProfile({ rep: 10 })).toMatchObject({ riderKg: 75, routeBests: {} })
    expect(restoreProfile({ riderKg: 'heavy', routeBests: [] } as never)).toMatchObject({
      riderKg: 75,
      routeBests: {},
    })
    expect(
      restoreProfile({
        riderKg: 82,
        routeBests: { good: 600, zero: 0, text: 'fast', nan: NaN } as never,
      }),
    ).toMatchObject({ riderKg: 82, routeBests: { good: 600 } })
  })

  it('keeps rider weight between 35 and 180 kg', () => {
    expect(setRiderKg(newProfile(), 20).riderKg).toBe(35)
    expect(setRiderKg(newProfile(), 500).riderKg).toBe(180)
    expect(setRiderKg(newProfile(), 82).riderKg).toBe(82)
    const p = newProfile()
    expect(setRiderKg(p, NaN)).toBe(p)
  })

  it('pays distance Rep for what was ridden, not the road a fast track passes', () => {
    const { report } = applyRouteRide(
      newProfile(),
      ride({ routeId: 'route-overdrive', lengthMeters: 8000, climbMeters: 0 }),
      day,
    )
    expect(report.rep.routeRep).toBe(4 * 5)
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

  it('keeps a separate best for each number of laps', () => {
    const one = applyRouteRide(newProfile(), ride(), day).profile
    const three = applyRouteRide(
      one,
      ride({ laps: 3, finishSeconds: 1900, lengthMeters: 12_000, climbMeters: 450 }),
      day,
    )
    expect(three.report).toMatchObject({ previousBest: null, isBest: true })
    expect(three.profile.routeBests[routeBestKey('route-hill', 1)]).toBe(600)
    expect(three.profile.routeBests[routeBestKey('route-hill', 3)]).toBe(1900)
  })

  it('a Forfeit changes no best and earns no route Rep, but keeps riding Rep', () => {
    const first = applyRouteRide(newProfile(), ride(), day).profile
    const { profile, report } = applyRouteRide(
      first,
      ride({ finishSeconds: null, minutesRidden: 12 }),
      day,
    )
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
    expect(profile.chain).toMatchObject({ length: 1, lastRideDay: day })
    expect(report).toMatchObject({
      chainAfter: 1,
      chainBonusEligible: true,
      qualifying: true,
      repBefore: 450,
    })
    expect(report.rep.chainRep).toBe(25)
    expect(report.newOffers.map((o) => o.rank)).toEqual([2])
    expect(profile.pendingOffers).toEqual(report.newOffers)
    expect(profile.depths).toEqual(start.depths)
  })
})

describe('applying a Race', () => {
  const race = {
    track: 'furnace' as const,
    laps: 3,
    lapMeters: 8003,
    finished: true,
    place: 2,
    seconds: 25 * 60,
    warmupSeconds: 0,
    cardsPlayed: 0,
    standings: [],
  }

  it('pays for finishing place, the minutes and the Chain, and leaves Depth alone', () => {
    const { profile, report } = applyRace(newProfile(), race, '2026-12-14')
    expect(report.rep).toMatchObject({ raceRep: 286, ridingRep: 50, chainRep: 25 })
    expect(profile.rep).toBe(report.rep.total)
    expect(profile.chain).toMatchObject({ length: 1, lastRideDay: '2026-12-14' })
    expect(profile.depths).toEqual(newProfile().depths)
  })

  it('counts the warm-up as minutes ridden', () => {
    const { report } = applyRace(
      newProfile(),
      { ...race, finished: false, seconds: 5 * 60, warmupSeconds: 5 * 60 },
      '2026-12-14',
    )
    expect(report.rep.ridingRep).toBe(20)
  })

  it('pays 10% more for the place for each level above 4, and never less below it', () => {
    const rep = (difficulty?: number) =>
      applyRace(newProfile(), { ...race, difficulty }, '2026-12-14').report.rep
    expect([undefined, 1, 4, 6, 10].map((level) => rep(level).raceRep)).toEqual([
      286, 286, 286, 343, 458,
    ])
    expect([1, 10].map((level) => rep(level).ridingRep)).toEqual([50, 50])
    expect(rep(NaN).raceRep).toBe(286)
  })

  it('pays only for riding after quitting, even from the front', () => {
    const { report } = applyRace(
      newProfile(),
      { ...race, finished: false, place: 1, seconds: 10 * 60 },
      '2026-12-14',
    )
    expect(report.rep).toMatchObject({ raceRep: 0, ridingRep: 20, chainRep: 0 })
  })
})

describe('Rep across Regions', () => {
  const types: RideType[] = ['Threshold', 'Endurance', 'VO2 Max']
  const ridden = (type: RideType, minutes: number, bossWon: boolean) => {
    const ride = buildRide({ type, minutes, depth: 1, ftp: 250, seed: 1, demo: false })
    const ledger = ride.rivals.reduce(
      (l, rival) =>
        resolveChallenge(l, {
          passed: true,
          raceWon: rival.isBoss && bossWon,
          tookShortcut: false,
          isBoss: rival.isBoss,
        }),
      newLedger(),
    )
    return applyRide(
      newProfile(),
      {
        type,
        records: ledger.records,
        repScale: ride.repScale,
        minutesRidden: minutes,
        forfeited: false,
      },
      '2026-12-14',
    ).report.rep
  }

  it('pays second place in a 45-minute Race the same as a passed VO2 Max Ride with a Boss win', () => {
    const race = {
      track: 'furnace' as const,
      laps: 3,
      lapMeters: 8003,
      finished: true,
      place: 2,
      seconds: 45 * 60,
      warmupSeconds: 0,
      cardsPlayed: 0,
      standings: [],
    }
    const rep = (place: number, warmupSeconds = 0) =>
      applyRace(newProfile(), { ...race, place, warmupSeconds }, '2026-12-14').report.rep

    expect(rep(2).total).toBe(ridden('VO2 Max', 45, true).total)
    expect(rep(2, 300).raceRep).toBe(rep(2).raceRep)
    expect(rep(1).raceRep).toBeGreaterThan(rep(2).raceRep)
    expect(rep(3).raceRep).toBeLessThan(rep(2).raceRep)
    expect(rep(4).raceRep).toBeLessThan(rep(3).raceRep)
    // A bigger field never turns a finish into nothing.
    for (const place of [5, 10]) expect(rep(place).raceRep).toBe(rep(4).raceRep)
  })

  it('the same minutes with every Challenge passed pay the same everywhere, Boss won or not', () => {
    // 60 min: 420 Challenge + 120 riding + 25 Chain, and 200 for the Boss
    expect(types.map((type) => ridden(type, 60, false).total)).toEqual([565, 565, 565])
    expect(types.map((type) => ridden(type, 60, true).total)).toEqual([765, 765, 765])
    expect(types.map((type) => ridden(type, 45, false).total)).toEqual([430, 430, 430])
  })
})

describe('the Depth goal and the FTP test', () => {
  const day = '2026-12-14'
  const at = (Threshold: number, others: number): Profile => ({
    ...newProfile(),
    rep: 6000,
    depths: { Threshold, Endurance: others, 'VO2 Max': others },
  })
  const beatBoss = (profile: Profile) =>
    applyRide(
      profile,
      { type: 'Threshold', records: [bossWin], repScale: 1, minutesRidden: 30, forfeited: false },
      day,
    )
  const test = { minutesRidden: 20, ftp: 280, bestMinuteWatts: 373 }
  const bonuses = (profile: Profile) => profile.pendingOffers.filter((o) => o.bonus)

  it('reaching Depth 8 in a Region earns one bonus Offer, and going deeper earns no more', () => {
    expect(bonuses(beatBoss(at(6, 1)).profile)).toEqual([])
    const reached = beatBoss(at(7, 1)).profile
    expect(bonuses(reached)).toMatchObject([{ bonus: 'depth' }])
    expect(bonuses(beatBoss(reached).profile)).toHaveLength(1)
  })

  it('asks for an FTP test only once the last Region reaches Depth 8', () => {
    expect(ftpTestDue(beatBoss(at(7, 7)).profile)).toBe(false)
    expect(ftpTestDue(beatBoss(at(7, 8)).profile)).toBe(true)
  })

  it('finishing the due test pays one signature move Offer and resets every Depth', () => {
    const { profile, earnings } = applyRampTest(at(8, 9), test, day)
    expect(profile.depths).toEqual(newProfile().depths)
    expect(bonuses(profile)).toMatchObject([{ bonus: 'ftpTest' }])
    expect(bonuses(profile)[0]!.itemIds.map((id) => item(id).slot)).toEqual([
      'move',
      'move',
      'move',
    ])
    expect(earnings.newOffers).toEqual(profile.pendingOffers)
    expect(bonuses(applyRampTest(profile, test, '2026-12-15').profile)).toHaveLength(1)
  })

  it('an early test resets Depth without the bonus; a stopped one changes neither', () => {
    const early = applyRampTest(at(8, 3), test, day).profile
    expect(early.depths).toEqual(newProfile().depths)
    expect(bonuses(early)).toEqual([])
    const stopped = applyRampTest(
      at(8, 8),
      { minutesRidden: 5, ftp: null, bestMinuteWatts: null },
      day,
    ).profile
    expect(stopped.depths.Threshold).toBe(8)
    expect(bonuses(stopped)).toEqual([])
  })
})

describe('the FTP Test highlight', () => {
  const stopped = { minutesRidden: 5, ftp: null, bestMinuteWatts: null }
  const finished = { minutesRidden: 20, ftp: 240, bestMinuteWatts: 320 }

  it('ends with the first finished test, even if the rider keeps their old FTP', () => {
    const start = setFtp(newProfile(), 200, 'entered')
    expect(applyRampTest(start, stopped, '2026-12-14').profile.ftpTested).toBe(false)
    const tested = applyRampTest(start, finished, '2026-12-14').profile
    expect(tested).toMatchObject({ ftp: 200, ftpSource: 'entered', ftpTested: true })
    expect(setFtp(tested, 210, 'entered').ftpTested).toBe(true)
  })

  it('counts a test taken before this was saved', () => {
    expect(restoreProfile({ ftp: 240, ftpSource: 'tested' }).ftpTested).toBe(true)
    expect(restoreProfile({ ftp: 240, ftpSource: 'entered' }).ftpTested).toBe(false)
    expect(restoreProfile({ ftp: 210, ftpSource: 'entered', ftpTested: true }).ftpTested).toBe(true)
  })
})

describe('Speed Trap sound settings', () => {
  it('start on, stay as the rider left them, and survive a save with no usable volume', () => {
    expect(restoreProfile({})).toMatchObject({ trapSounds: true, trapVolume: 0.7 })
    expect(
      restoreProfile(
        JSON.parse(JSON.stringify({ ...newProfile(), trapSounds: false, trapVolume: 0.25 })),
      ),
    ).toMatchObject({ trapSounds: false, trapVolume: 0.25 })
    for (const trapVolume of [null, 'loud', 7, -1] as unknown as number[])
      expect(restoreProfile({ trapVolume }).trapVolume).toBe(0.7)
  })
})

describe('a Time Trial', () => {
  const ride = {
    routeId: 'route-sizzle',
    laps: 2,
    minutesRidden: 12,
    finishSeconds: null,
    lengthMeters: 2951,
    climbMeters: 49,
    timeTrial: { finished: true, bestLapSeconds: 150, attempts: 3 },
  }

  it('sets no total time and pays no new-best bonus, but earns Route Rep once finished', () => {
    const before = { ...newProfile(), routeBests: { 'route-sizzle@2': 400 } }
    const { profile, report } = applyRouteRide(before, ride, '2026-12-23')
    expect(profile.routeBests).toEqual({ 'route-sizzle@2': 400 })
    expect(report).toMatchObject({ previousBest: null, isBest: false })
    const ordinary = applyRouteRide(
      newProfile(),
      { ...ride, timeTrial: undefined, finishSeconds: 390 },
      '2026-12-23',
    )
    expect(report.rep.routeRep).toBeGreaterThan(0)
    expect(report.rep.routeRep).toBe(ordinary.report.rep.routeRep)
  })

  it('pays no Route Rep when forfeited', () => {
    const { report } = applyRouteRide(
      newProfile(),
      { ...ride, timeTrial: { ...ride.timeTrial, finished: false } },
      '2026-12-23',
    )
    expect(report.rep.routeRep).toBe(0)
  })
})

describe('the saved difficulty level', () => {
  it('is 4 until set, and stays a level whatever was stored', () => {
    const restored = (raceDifficulty: unknown) =>
      restoreProfile({ raceDifficulty: raceDifficulty as number }).raceDifficulty
    expect(restoreProfile({}).raceDifficulty).toBe(4)
    expect([7, 99, 0, 4.5, '7', null].map(restored)).toEqual([7, 10, 1, 5, 4, 4])
  })
})
