import { createRace, dogOf, stepRace, type RaceState } from './raceSim'
import { chooseMove, field, tactics, type Move, type MoveKind, type View } from './tactics'

const nova = field.sitter[1]
const move = (kind: MoveKind, until = 0): Move => ({
  kind,
  from: 0,
  least: until,
  until,
  effort: 1.5,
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
  company: false,
}
const next = (now: Move, seen: Partial<View> = {}, profile = nova) =>
  chooseMove(profile, { ...view, ...seen }, now, () => 0.5).kind

describe('a breakaway', () => {
  it('holds an attack for its whole length', () => {
    expect(next(move('attack', 130))).toBe('attack')
  })

  it('starts when an attack has opened a gap', () => {
    expect(next(move('attack'))).toBe('break')
  })

  it('does not start without a gap, and the NPC does not just attack again', () => {
    expect(['break', 'attack']).not.toContain(next(move('attack'), { clear: false }))
  })

  it('takes in an NPC that has bridged to it', () => {
    expect(next(move('chase'), { gapAhead: 3.4, speedAhead: 14, company: true })).toBe('break')
    expect(next(move('chase'), { gapAhead: 3.4, speedAhead: 14 })).not.toBe('break')
  })

  it('ends when the group is caught or the legs run low', () => {
    expect(next(move('break'), { clear: false })).not.toBe('break')
    expect(next(move('break'), { legs: tactics.breakLegs })).not.toBe('break')
  })

  it('shares the work: a long turn on the front ends in a swap', () => {
    expect(next(move('break'), { frontSeconds: 20 })).toBe('swap')
    expect(next(move('break'), { frontSeconds: 20, gapBehind: null })).toBe('break')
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
