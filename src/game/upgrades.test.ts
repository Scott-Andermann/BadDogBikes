import { describe, expect, it } from 'vitest'
import type { Perk } from '../progression/catalog'
import { challengeRep } from '../progression/rep'
import {
  compliance, createChallenge, finishChallenge, startAutopilot, stepChallenge, takeShortcut, targetWatts, type ChallengeState,
} from './challengeSim'
import { activeBonuses, newLedger, pickUpgrade, resolveChallenge, type Outcome } from './ledger'
import { offerUpgrades, raceBoosts, upgrade, upgrades, type UpgradeId } from './upgrades'

const pass: Outcome = { passed: true, raceWon: false, tookShortcut: false, isBoss: false }
const loss: Outcome = { ...pass, passed: false }
const noLuck = { roll: 0.99, chance: 0 }
const holding = (...ids: UpgradeId[]) => ids.reduce(pickUpgrade, newLedger({ shields: 0 }))

describe('Upgrade offers', () => {
  it('always shows three different Upgrades, mixing points and race help', () => {
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 200; i++) {
      const offer = offerUpgrades([], random)
      expect(new Set(offer).size).toBe(3)
      expect(new Set(offer.map((id) => upgrade(id).kind)).size).toBe(2)
    }
  })

  it('stops offering an Upgrade at its limit', () => {
    const maxed = upgrades.filter((x) => x.id !== 'aero' && x.id !== 'biscuit').flatMap((x) => Array<UpgradeId>(x.max).fill(x.id))
    expect(offerUpgrades(maxed, () => 0.5).sort()).toEqual(['aero', 'biscuit'])
  })
})

describe('Dog perks in a Run', () => {
  const ledgerFor = (perk: Perk) => newLedger({ shields: 0, perk })

  it('the Border Collie sees four different Upgrades', () => {
    expect(new Set(offerUpgrades([], () => 0.5, { size: ledgerFor('fourthUpgrade').offerSize })).size).toBe(4)
  })

  it('a redraw shows none of the refused cards, unless too few others are left', () => {
    const refused = offerUpgrades([], () => 0.1)
    const next = offerUpgrades([], () => 0.1, { refused })
    expect(next).toHaveLength(3)
    expect(next.filter((id) => refused.includes(id))).toEqual([])

    const nearlyMaxed = upgrades.filter((x) => !['aero', 'biscuit', 'bounty', 'polish'].includes(x.id)).flatMap((x) => Array<UpgradeId>(x.max).fill(x.id))
    const tight = offerUpgrades(nearlyMaxed, () => 0.1, { refused: ['aero', 'biscuit', 'bounty'] })
    expect(tight).toHaveLength(3)
    expect(tight).toContain('polish')
  })

  it('the Bulldog doubles Rep, Upgrades included, only when a Challenge is lost', () => {
    const held = pickUpgrade(ledgerFor('lossRepDouble'), 'biscuit')
    expect(challengeRep(resolveChallenge(held, loss, noLuck).records[0]!)).toBe(40) // (10 + 10) × 2
    expect(challengeRep(resolveChallenge(held, pass, noLuck).records[0]!)).toBe(38) // 25 × 1.1 + 10
  })

  it('the Shiba keeps raising the Streak multiplier to ×2.5; other Dogs stop at ×2', () => {
    const rideOn = (perk?: Perk) => Array.from({ length: 20 }).reduce<ReturnType<typeof newLedger>>((l) => resolveChallenge(l, pass, noLuck), newLedger({ shields: 0, perk }))
    expect(challengeRep(rideOn('streakCapRaised').records[19]!)).toBe(250) // Gold 100
    expect(challengeRep(rideOn().records[19]!)).toBe(200)
  })
})

describe('Upgrade points', () => {
  it('adds flat Rep before the multiplier, and a miss still earns the per-Challenge bonus', () => {
    const held = holding('biscuit', 'biscuit', 'clean-paws', 'multiplier')
    // Cyan 25 × 1.1 Streak = 27.5, +20 biscuits, +25 Pass = 72.5, × 1.25
    expect(challengeRep(resolveChallenge(held, pass, noLuck).records[0]!)).toBe(91)
    // Grey 10, +20 biscuits = 30, × 1.25
    expect(challengeRep(resolveChallenge(held, loss, noLuck).records[0]!)).toBe(38)
  })

  it('pays race bounties only for a race win that counts', () => {
    const held = holding('bounty', 'comeback')
    const won = { ...pass, raceWon: true, comeback: true }
    expect(resolveChallenge(held, won, noLuck).records[0]!.bonusRep).toBe(100)
    expect(resolveChallenge(held, { ...won, comeback: false }, noLuck).records[0]!.bonusRep).toBe(40)
    expect(resolveChallenge(held, { ...won, passed: false }, noLuck).records[0]!.bonusRep).toBe(0)
  })

  it('Streak Keeper saves the Streak once', () => {
    let ledger = resolveChallenge(holding('streak-keeper'), pass, noLuck)
    ledger = resolveChallenge(ledger, loss, noLuck)
    expect(ledger.streak).toBe(1)
    expect(resolveChallenge(ledger, loss, noLuck).streak).toBe(0)
  })

  it('Chrome Polish lifts only the next Pass', () => {
    let ledger = resolveChallenge(holding('polish'), loss, noLuck)
    ledger = resolveChallenge(resolveChallenge(ledger, pass, noLuck), pass, noLuck)
    expect(ledger.records.map((r) => r.grade)).toEqual(['Grey', 'Magenta', 'Cyan'])
  })

  it('a second Chrome Polish is not lost while the first is unspent', () => {
    let ledger = holding('polish', 'polish')
    ledger = resolveChallenge(resolveChallenge(ledger, pass, noLuck), pass, noLuck)
    expect(ledger.records.map((r) => r.grade)).toEqual(['Magenta', 'Magenta'])
  })
})

describe('active bonuses shown in Recovery', () => {
  const texts = (ledger: ReturnType<typeof holding>) => activeBonuses(ledger).map((b) => b.text)

  it('adds up copies of the same Upgrade', () => {
    expect(texts(holding('biscuit', 'aero', 'biscuit', 'biscuit'))).toEqual(['+30 Rep every Challenge', '+4% speed'])
  })

  it('drops one-time bonuses once they are used', () => {
    const held = holding('streak-keeper', 'polish')
    expect(activeBonuses(held)).toHaveLength(2)
    const passed = resolveChallenge(held, pass, noLuck) // spends Chrome Polish
    expect(activeBonuses(passed).map((b) => b.id)).toEqual(['streak-keeper'])
    expect(activeBonuses(resolveChallenge(passed, loss, noLuck))).toEqual([]) // spends the Streak Keeper
  })

  it('shows saves that came with the Rig', () => {
    expect(activeBonuses(newLedger({ shields: 2, perk: 'firstPassBump' }))).toHaveLength(2)
  })
})

describe('race Upgrades', () => {
  const start = (...ids: UpgradeId[]) => createChallenge({
    planWatts: 250, ftp: 250, durationS: 60, shortcuts: [{ opensAt: 5, closesAt: 13, duration: 20 }], burstMultiplier: 1,
    firstShortcutDouble: false, rivalPace: 1, rivalQuirk: 'steady', boosts: raceBoosts(ids),
  })
  const ride = (s: ChallengeState, seconds: number, pedaling = true) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) s = stepChallenge(s, 0.1, { pedaling })
    return s
  }
  const plain = ride(start(), 60)

  it('Aero Tuck speeds up the Dog without changing the watts', () => {
    const aero = ride(start('aero'), 60)
    expect(aero.dogDist / plain.dogDist).toBeCloseTo(1.04, 2)
    expect(aero.power).toBeCloseTo(plain.power)
  })

  it('Squeaky Toy costs the Rival ground; Slipstream helps only from behind', () => {
    expect(plain.rivalDist - ride(start('squeaky-toy'), 60).rivalDist).toBeCloseTo(2.4, 0)
    const behind = { ...start('slipstream'), rivalDist: 2 }
    const ahead = { ...start('slipstream'), rivalDist: -2 }
    expect(ride(behind, 10).dogDist).toBeGreaterThan(ride(ahead, 10).dogDist + 0.3)
  })

  it('Autopilot eases the trainer for 10 s, holds speed, and is not judged', () => {
    const before = ride(start('autopilot'), 20)
    const on = startAutopilot(before)
    expect(targetWatts(on)).toBeLessThan(250 * 0.6)
    const after = ride(on, 10, false) // feet up for all 10 s
    expect((after.dogDist - before.dogDist) / 10).toBeCloseTo(before.speed, 1)
    expect(compliance(after)).toBeCloseTo(compliance(before), 2)
    expect(targetWatts(after)).toBe(250)
    expect(startAutopilot(after)).toBe(after) // one charge per Challenge
    expect(finishChallenge(ride(after, 30)).passed).toBe(true)
    expect(startAutopilot(ride(start(), 20)).autopilot).toBeNull() // not without the Upgrade
  })

  it('Autopilot and a Shortcut never run together', () => {
    const onShortcut = takeShortcut(ride(start('autopilot'), 6))
    expect(startAutopilot(onShortcut)).toBe(onShortcut)
    const gliding = startAutopilot(ride(start('autopilot'), 6))
    expect(takeShortcut(gliding).autopilot).toBeNull()
  })

  it('Heavy Collar raises the target, within the 150% FTP limit', () => {
    expect(targetWatts(start('heavy-collar'))).toBeCloseTo(257.5)
    expect(targetWatts(createChallenge({ ...start('heavy-collar'), planWatts: 370 }))).toBe(375)
  })
})
