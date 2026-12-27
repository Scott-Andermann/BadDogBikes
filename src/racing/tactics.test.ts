import { createRace, dogOf, stepRace, type RaceState } from './raceSim'
import {
  chooseMove,
  field,
  rideMove,
  tactics,
  type Move,
  type MoveKind,
  type RivalProfile,
  type View,
} from './tactics'
import { drafting } from './physics'

const nova = field.sitter[1]
const move = (kind: MoveKind, until = 0): Move => ({
  kind,
  from: 0,
  least: until,
  until,
  effort: 1.5,
  ...(kind === 'break' && { inBreak: true }),
})
/** Mid-Race on the front, with a rider on its wheel and the rest well behind. */
const view: View = {
  t: 100,
  meters: 4000,
  left: 4000,
  raceMeters: 8000,
  legs: 0.8,
  tired: false,
  gapAhead: null,
  speedAhead: 0,
  gapBehind: 3.4,
  frontSeconds: 2,
  speed: 14,
  lastAttackEnd: -999,
  clear: true,
  partners: 1,
  breakaway: true,
  leaderSeconds: 0,
  freeloaded: false,
  dropped: 2,
}
const next = (now: Move, seen: Partial<View> = {}, profile: RivalProfile = nova) =>
  chooseMove(profile, { ...view, ...seen }, now, () => 0.5).kind

const solo: Partial<View> = { partners: 0, breakaway: false }

describe('a breakaway', () => {
  it('holds an attack for its whole length', () => {
    expect(next(move('attack', 130), solo)).toBe('attack')
  })

  it('starts when an attack has opened a gap', () => {
    expect(next(move('attack'), solo)).toBe('break')
  })

  it('does not start without a gap, and the NPC does not just attack again', () => {
    expect(['break', 'attack']).not.toContain(next(move('attack'), { ...solo, clear: false }))
  })

  it('does not start off riders who were already dropped before the attack', () => {
    expect(next({ ...move('attack'), dropped: 2 }, solo)).not.toBe('break')
    expect(next({ ...move('attack'), dropped: 1 }, solo)).toBe('break')
  })

  it('takes in an NPC that has bridged to it', () => {
    expect(next(move('chase'), { gapAhead: 3.4, speedAhead: 14 })).toBe('break')
    expect(next(move('chase'), { gapAhead: 3.4, speedAhead: 14, breakaway: false })).not.toBe(
      'break',
    )
  })

  it('ends when the group is caught or the legs run low', () => {
    expect(next(move('break'), { ...solo, clear: false })).not.toBe('break')
    expect(next(move('break'), { breakaway: false })).not.toBe('break')
    expect(next(move('break'), { legs: tactics.breakLegs })).not.toBe('break')
  })

  it('shares the work: a long turn on the front ends in a swap', () => {
    expect(next(move('break'), { frontSeconds: 20 })).toBe('swap')
    expect(next(move('break'), { frontSeconds: 20, gapBehind: null })).toBe('break')
  })

  it('lets a rider finish its swap, then works again even when only the rider is with it', () => {
    const swapping = { ...move('swap', 130), least: 90, inBreak: true }
    expect(next(swapping)).toBe('swap')
    expect(next({ ...swapping, kind: 'sit', until: 100 }, { gapAhead: 3.4, speedAhead: 14 })).toBe(
      'break',
    )
  })

  it('keeps a two-NPC break together through turns on the front', () => {
    const race = createRace(1e5, 1)
    const [first, second, third] = race.racers.slice(1)
    const breaking = { ...move('break', 100), inBreak: true }
    let s: RaceState = {
      ...race,
      t: 100,
      racers: [
        { ...dogOf(race), meters: 1900, speed: 10 },
        { ...first!, meters: 2030, speed: 14, nextThink: 100, move: breaking },
        { ...second!, meters: 2026.6, speed: 14, nextThink: 100, move: breaking },
        { ...third!, meters: 1000, speed: 10, nextThink: 100 },
      ],
    }
    let swaps = 0
    for (let i = 0; i < 1800; i++) {
      const was = s.racers.map((x) => x.move.kind)
      s = stepRace(s, 0.1, 0.5)
      swaps += s.racers
        .slice(1, 3)
        .filter((x, j) => x.move.kind === 'swap' && was[j + 1] !== 'swap').length
    }
    expect(swaps).toBeGreaterThanOrEqual(2)
    for (const x of s.racers.slice(1, 3)) expect(x.move.inBreak).toBe(true)
    expect(Math.abs(s.racers[1]!.meters - s.racers[2]!.meters)).toBeLessThanOrEqual(drafting.reach)
  })

  it('stays away when nobody chases', () => {
    const race = createRace(1e5, 1)
    const npc = race.racers[1]!
    let s: RaceState = {
      ...race,
      t: 100,
      racers: [
        { ...dogOf(race), meters: 2000, speed: 13 },
        { ...npc, meters: 2030, speed: 16, nextThink: 0, move: move('attack') },
      ],
    }
    for (let i = 0; i < 600; i++) s = stepRace(s, 0.1, 0.9)
    const away = s.racers[1]!
    expect(away.move.kind).toBe('break')
    expect(away.meters - dogOf(s).meters).toBeGreaterThan(30)
    expect(away.effort / away.profile!.ftp).toBeGreaterThanOrEqual(1)
  })
})

describe('a partnership', () => {
  it('takes in an NPC that never attacked', () => {
    expect(next(move('sit'), { gapAhead: 3.4, speedAhead: 13 })).toBe('break')
  })

  it('ends an attack or surge against a partner at once', () => {
    expect(next(move('attack', 130))).toBe('break')
    expect(next(move('surge', 160))).toBe('break')
  })

  it('leaves a group that is not a breakaway to race as usual', () => {
    expect(next(move('attack', 130), { breakaway: false })).toBe('attack')
  })

  it('stops pulling for a partner who sits on', () => {
    const refused = chooseMove(nova, { ...view, freeloaded: true }, move('break'), () => 0.5)
    expect([refused.kind, refused.inBreak]).toEqual(['sit', true])
  })

  it('ends with 1,000 m left', () => {
    expect(next(move('break'), { left: 1001 })).toBe('break')
    expect(next(move('break'), { left: 1000 })).not.toBe('break')
  })

  it('rejoins only with recovered legs, but carries on down to the last of them', () => {
    expect(chooseMove(nova, { ...view, legs: 0.2 }, move('sit'), () => 0.5).inBreak).toBeFalsy()
    expect(next(move('sit'), { legs: 0.3 })).toBe('break')
    expect(next(move('break'), { legs: 0.2 })).toBe('break')
  })

  it('does not attack a partner while too spent to rejoin', () => {
    // Just outside the truce, where a bold rider would otherwise go on little in the legs.
    const spent = { legs: 0.25, left: 1100, gapAhead: 3.4, speedAhead: 8 }
    expect(['attack', 'surge']).not.toContain(next(move('sit'), spent, field.attacker[0]))
  })

  it('comes past a partner who has led for its own turn', () => {
    const behind = { ...view, gapAhead: 3.4, speedAhead: 14 }
    expect(rideMove(nova, { ...behind, leaderSeconds: 10 }, move('break'), 0.7).follow).toBe(true)
    expect(rideMove(nova, { ...behind, leaderSeconds: 16 }, move('break'), 0.7).follow).toBe(false)
  })
})
