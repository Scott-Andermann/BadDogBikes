import { newLedger, resolveChallenge, type Outcome } from './ledger'
import { createChallenge, finishChallenge, openShortcut, startAutopilot, stepChallenge, takeShortcut, targetWatts, type ShortcutSpot } from './challengeSim'
import { pedalStep, type Ridden } from './testRide'
import { raceBoosts } from './upgrades'

const pass: Outcome = { passed: true, raceWon: false, tookShortcut: false, isBoss: false }
const loss: Outcome = { passed: false, raceWon: false, tookShortcut: false, isBoss: false }
const noLuck = { roll: 0.99, chance: 0 }

describe('run ledger', () => {
  it('raises Grade with the Streak: Cyan, Magenta at 3, Gold at 5', () => {
    let ledger = newLedger({ shields: 0 })
    for (let i = 0; i < 5; i++) ledger = resolveChallenge(ledger, pass, noLuck)
    expect(ledger.records.map((r) => r.grade)).toEqual(['Cyan', 'Cyan', 'Magenta', 'Magenta', 'Gold'])
  })

  it('a loss gives Grey and resets the Streak, unless a Shield absorbs it', () => {
    let ledger = newLedger({ shields: 1 })
    ledger = resolveChallenge(ledger, pass, noLuck)
    ledger = resolveChallenge(ledger, pass, noLuck)
    ledger = resolveChallenge(ledger, loss, noLuck) // shielded
    expect(ledger.records[2]).toMatchObject({ grade: 'Grey', streak: 2, shieldUsed: true })
    ledger = resolveChallenge(ledger, loss, noLuck) // no shields left
    expect(ledger.records[3]).toMatchObject({ grade: 'Grey', streak: 0, shieldUsed: false })
  })

  it('a race won after taking a Shortcut gives Magenta; a Boss race win gives Gold', () => {
    let ledger = newLedger({ shields: 0 })
    ledger = resolveChallenge(ledger, { ...pass, raceWon: true, tookShortcut: true }, noLuck)
    ledger = resolveChallenge(ledger, { ...pass, raceWon: true, isBoss: true }, noLuck)
    expect(ledger.records.map((r) => r.grade)).toEqual(['Magenta', 'Gold'])
  })

  it('a race win never counts without a Pass', () => {
    const ledger = resolveChallenge(newLedger({ shields: 0 }), { ...loss, raceWon: true, tookShortcut: true, isBoss: true }, noLuck)
    expect(ledger.records[0]).toMatchObject({ grade: 'Grey', raceWon: false })
  })

  it('Nose can raise a Pass one Grade but never a loss', () => {
    const lucky = { roll: 0.01, chance: 0.3 }
    let ledger = resolveChallenge(newLedger({ shields: 0 }), pass, lucky)
    expect(ledger.records[0]?.grade).toBe('Magenta')
    ledger = resolveChallenge(ledger, loss, lucky)
    expect(ledger.records[1]?.grade).toBe('Grey')
  })
})

describe('challenge sim', () => {
  const spot: ShortcutSpot = { opensAt: 2, closesAt: 10, duration: 20 }
  const base = {
    planWatts: 300, ftp: 250, durationS: 60, shortcuts: [spot], burstMultiplier: 1,
    firstShortcutDouble: false, rivalPace: 1, rivalQuirk: 'steady' as const,
  }
  type S = Ridden
  const ride = (state: S, seconds: number, pedaling: boolean | ((t: number) => boolean)) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
      state = pedalStep(state, 0.1, { pedaling: typeof pedaling === 'function' ? pedaling(state.t) : pedaling })
    }
    return state
  }
  const takeAt = (config: typeof base, at: number) => takeShortcut(ride(createChallenge(config), at, true))

  it('a Shortcut can only be taken while its sign is open, and only once', () => {
    expect(openShortcut(ride(createChallenge(base), 1, true))).toBeNull()
    expect(takeShortcut(ride(createChallenge(base), 1, true)).active).toBeNull()
    const taken = takeAt(base, 3)
    expect(taken.active?.until).toBeCloseTo(23)
    const afterwards = ride(taken, 21, true)
    expect(afterwards.active).toBeNull()
    expect(takeShortcut(afterwards).active).toBeNull()
    expect(takeAt(base, 11).active).toBeNull()
  })

  it('raises the target 10% for the Shortcut, capped at 150% FTP and never below the Plan', () => {
    const taken = takeAt(base, 3)
    expect(targetWatts(taken)).toBeCloseTo(330)
    expect(targetWatts(ride(taken, 21, true))).toBe(300)
    expect(targetWatts(takeAt({ ...base, planWatts: 360 }, 3))).toBe(375)
    expect(targetWatts(takeAt({ ...base, planWatts: 400 }, 3))).toBe(400)
  })

  it('gains ground only while holding the raised target, and keeps what was gained', () => {
    const held = ride(takeAt(base, 3), 20, true)
    const quit = ride(ride(takeAt(base, 3), 10, true), 10, false)
    expect(held.shortcutGain).toBeGreaterThan(2)
    expect(quit.shortcutGain).toBeGreaterThan(0.5)
    expect(quit.shortcutGain).toBeLessThan(held.shortcutGain * 0.7)
  })

  it('Burst and the first-Shortcut perk both add ground', () => {
    const plain = ride(takeAt(base, 3), 20, true).shortcutGain
    expect(ride(takeAt({ ...base, burstMultiplier: 1.5 }, 3), 20, true).shortcutGain).toBeCloseTo(plain * 1.5, 1)
    expect(ride(takeAt({ ...base, firstShortcutDouble: true }, 3), 20, true).shortcutGain).toBeCloseTo(plain * 2, 1)
  })

  it('riding the Plan instead of the raised target gains no ground', () => {
    let state: S = takeAt(base, 3)
    for (let i = 0; i < 190; i++) state = pedalStep(state, 0.1, { pedaling: true, atPlan: true })
    expect(state.active).not.toBeNull()
    expect(state.shortcutGain).toBe(0)
  })

  describe('without ERG, the rider sets the power', () => {
    const push = (state: S, seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 10); i++) state = pedalStep(state, 0.1, { pedaling: true, push: true })
      return state
    }
    // Behind a slightly faster Rival with 20 s left and no Shortcut.
    const behind = ride(createChallenge({ ...base, shortcuts: [], rivalPace: 1.04 }), 40, true)

    it('a late push catches a Rival that steady riding loses to', () => {
      expect(finishChallenge(ride(behind, 20, true), true).raceWon).toBe(false)
      expect(finishChallenge(push(behind, 20), true)).toMatchObject({ raceWon: true, tookShortcut: false })
    })

    it('a push tires the simulated rider, so it cannot last the whole Challenge', () => {
      const fresh = push(createChallenge(base), 10)
      const spent = push(createChallenge(base), 50)
      expect(fresh.power).toBeGreaterThan(330)
      expect(spent.power).toBeLessThan(325)
      expect(spent.power).toBeGreaterThan(290)
    })
  })

  describe('speed comes from watts and slope alone', () => {
    const roll = (state: S, seconds: number, slope: number) => {
      for (let i = 0; i < Math.round(seconds * 10); i++) state = pedalStep(state, 0.1, { pedaling: true, slope })
      return state
    }
    const plain = { ...base, shortcuts: [] }

    it('ignores cadence: the same watts cover the same ground at 70 or 110 rpm', () => {
      const from = (cadence: number) => ride({ ...createChallenge(plain), cadence }, 5, true).dogDist
      expect(from(110)).toBe(from(70))
    })

    it('climbs slower and descends faster at the same watts', () => {
      const [up, flat, down] = [0.08, 0, -0.08].map((slope) => roll(createChallenge(plain), 10, slope))
      expect(up!.dogDist).toBeLessThan(flat!.dogDist * 0.95)
      expect(down!.dogDist).toBeGreaterThan(flat!.dogDist * 1.05)
      expect(up!.power).toBe(flat!.power)
    })

    it('Autopilot started on a descent does not keep the downhill speed on the flat', () => {
      const boosts = raceBoosts(['autopilot'])
      const started = startAutopilot(roll(createChallenge({ ...plain, boosts }), 10, -0.1))
      const after = roll(started, 5, 0)
      expect((after.dogDist - started.dogDist) / 5).toBeLessThan(1.05)
    })

    it('Autopilot started before the legs are up to speed still rides at the Plan', () => {
      const boosts = raceBoosts(['autopilot'])
      const rolling = stepChallenge(createChallenge({ ...plain, boosts }), 0.1, { watts: plain.planWatts / 2, cadence: 85 })
      const started = startAutopilot(rolling)
      const after = roll(started, 5, 0)
      expect((after.dogDist - started.dogDist) / 5).toBeCloseTo(1)
    })
  })

  it('being ahead of the Rival without a Pass is not a race win', () => {
    const slowRival = createChallenge({ ...base, rivalPace: 0.1 })
    const result = finishChallenge(ride(slowRival, 60, true), false)
    expect(result.dogAhead).toBe(true)
    expect(result.raceWon).toBe(false)
  })

  describe('the race is as close in a long Challenge as in a short one', () => {
    const atPlan = (config: Partial<typeof base>, shortcut: boolean) => {
      let s = createChallenge({ ...base, shortcuts: shortcut ? [spot] : [], ...config })
      while (s.t < s.durationS) {
        if (shortcut && s.t > 3) s = takeShortcut(s)
        s = stepChallenge(s, 0.1, { watts: targetWatts(s), cadence: 90 })
      }
      return s
    }

    it.each([60, 510])('a Rival 3%% faster leads by 1.8 after %i s at the Plan', (durationS) => {
      const end = atPlan({ durationS, rivalPace: 1.03 }, false)
      expect(end.rivalDist - end.dogDist).toBeCloseTo(1.8, 1)
    })

    it('a held Shortcut is worth the same ground', () => {
      const [short, long] = [60, 510].map((durationS) => atPlan({ durationS }, true))
      expect(short!.dogDist - short!.rivalDist).toBeGreaterThan(2)
      // Only the watts' share of the gain shrinks with length; the Shortcut's own gain must not.
      expect(long!.dogDist - long!.rivalDist).toBeGreaterThan(2)
      expect(long!.shortcutGain).toBeCloseTo(short!.shortcutGain, 1)
    })
  })
})
