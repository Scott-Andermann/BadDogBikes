import { describe, expect, it } from 'vitest'
import { newLedger, resolveChallenge, type Outcome } from './ledger'
import { createChallenge, finishChallenge, stepChallenge, surge, targetWatts } from './challengeSim'

const pass: Outcome = { passed: true, raceWon: false, surged: false, isBoss: false }
const loss: Outcome = { passed: false, raceWon: false, surged: false, isBoss: false }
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

  it('a race won with a Surge gives Magenta; a Boss race win gives Gold', () => {
    let ledger = newLedger({ shields: 0 })
    ledger = resolveChallenge(ledger, { ...pass, raceWon: true, surged: true }, noLuck)
    ledger = resolveChallenge(ledger, { ...pass, raceWon: true, isBoss: true }, noLuck)
    expect(ledger.records.map((r) => r.grade)).toEqual(['Magenta', 'Gold'])
  })

  it('a race win never counts without a Pass', () => {
    const ledger = resolveChallenge(newLedger({ shields: 0 }), { ...loss, raceWon: true, surged: true, isBoss: true }, noLuck)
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
  const base = {
    planWatts: 300, ftp: 250, durationS: 10, charges: 2, burstMultiplier: 1,
    firstSurgeDouble: false, rivalPace: 1, rivalQuirk: 'steady' as const,
  }
  const ride = (state: ReturnType<typeof createChallenge>, seconds: number, pedaling: boolean | ((t: number) => boolean)) => {
    for (let i = 0; i < seconds * 10; i++) {
      state = stepChallenge(state, 0.1, { pedaling: typeof pedaling === 'function' ? pedaling(state.t) : pedaling })
    }
    return state
  }

  it('a Surge raises the target 10% but never above 150% FTP, and never below the Plan', () => {
    const normal = surge(createChallenge(base))
    expect(targetWatts(normal)).toBeCloseTo(330)
    const capped = surge(createChallenge({ ...base, planWatts: 360 })) // 396 > 375 cap
    expect(targetWatts(capped)).toBe(375)
    const aboveCap = surge(createChallenge({ ...base, planWatts: 400 })) // Plan already above cap
    expect(targetWatts(aboveCap)).toBe(400)
  })

  it('Surge charges run out', () => {
    let state = createChallenge(base)
    state = ride(surge(state), 4, true)
    state = ride(surge(state), 4, true)
    const third = surge(state)
    expect(third.surgesUsed).toBe(2)
    expect(targetWatts(third)).toBe(300)
  })

  it('steady pedaling passes; stopping half the time loses', () => {
    expect(finishChallenge(ride(createChallenge(base), 10, true)).passed).toBe(true)
    expect(finishChallenge(ride(createChallenge(base), 10, (t) => t % 2 < 1)).passed).toBe(false)
  })

  it('using every Surge charge while pedaling steadily still passes', () => {
    let state = createChallenge({ ...base, charges: 4, durationS: 15 })
    for (const at of [1, 4.5, 8, 11.5]) {
      state = ride(state, at - state.t, true)
      state = surge(state)
    }
    state = ride(state, 15 - state.t, true)
    expect(state.surgesUsed).toBe(4)
    expect(finishChallenge(state).passed).toBe(true)
  })

  it('being ahead of the Rival without a Pass is not a race win', () => {
    const slowRival = createChallenge({ ...base, rivalPace: 0.1 })
    const result = finishChallenge(ride(slowRival, 10, (t) => t % 2 < 1))
    expect(result.dogAhead).toBe(true)
    expect(result.raceWon).toBe(false)
  })

  it('Burst makes a Surge gain more ground', () => {
    const plain = ride(surge(createChallenge(base)), 10, true)
    const bursty = ride(surge(createChallenge({ ...base, burstMultiplier: 1.5 })), 10, true)
    expect(bursty.dogDist).toBeGreaterThan(plain.dogDist)
  })
})
