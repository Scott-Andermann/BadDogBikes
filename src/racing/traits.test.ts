import { newProfile } from '../app/profile'
import { item } from '../progression/catalog'
import { raceTraits, rigStats, type Rig } from '../progression/rig'
import { routes } from '../race/routes'
import { stopCue, upcoming, wallUp } from '../route/speedTraps'
import { speedAt } from './physics'
import {
  createRace,
  createRouteRace,
  dogOf,
  raceOver,
  stepRace,
  trapRider,
  type FieldTraits,
  type RaceState,
} from './raceSim'
import { fieldTraits, rivalLook, rivalRigs } from './rivalGear'
import type { RivalId } from './tactics'
import { standardRider, type RaceTraits } from './traits'
import { trapCard } from '../app/trapCard'

const rider = { ftp: 250, riderKg: 75 }
const sizzle = routes.find((r) => r.id === 'route-sizzle')!
const worst = raceTraits({ cornering: 0, braking: 0, cards: 0, aero: 0, drafting: 0, wake: 0 })
/** Gear for whichever engine the seed draws. */
const engines = (traits: RaceTraits): FieldTraits => ({ tread: traits, biscuit: traits })
const run = (r: RaceState, seconds: number, effort: number): RaceState => {
  for (let i = 0; i < seconds * 10; i++) r = stepRace(r, 0.1, effort)
  return r
}

/** Rides a Route alone to the line; `heeds` coasts whenever the cue says to. */
function solo(layout: (typeof routes)[number], traits: RaceTraits, heeds: boolean, trainer = true) {
  let r = createRouteRace(layout, 1, rider, 1, trainer, { rider: traits })
  r = { ...r, racers: [dogOf(r)] }
  let walls = 0
  while (!raceOver(r) && r.t < 20_000) {
    const me = trapRider(r, dogOf(r))!
    const cue = stopCue(me)
    if (wallUp(me)) walls++
    const rest = cue?.kind === 'repair' || (heeds && cue && cue.kind !== 'soon')
    r = stepRace(r, 0.1, rest ? 0 : 0.9)
  }
  return { dog: dogOf(r), walls }
}

describe('cornering', () => {
  it("raises the rider's corner speed and shows it in whole km/h, but not a rival's", () => {
    const r = createRouteRace(sizzle, 1, rider, 1, true, {
      rider: { ...standardRider, corner: 1.07 },
    })
    const posted = sizzle.traps[0]!.targetKmh
    const mine = trapRider(r, dogOf(r))!
    expect(upcoming(mine)!.targetKmh).toBeCloseTo(posted * 1.07)
    expect(upcoming(trapRider(r, r.racers[1]!)!)!.targetKmh).toBe(posted)
    expect(trapCard(mine)).toMatchObject({ targetKmh: Math.round(posted * 1.07) })
  })

  it('costs a careful rider less time', () => {
    const time = (corner: number) =>
      solo(sizzle, { ...standardRider, corner }, true).dog.finishedAt!
    expect(time(1.1)).toBeLessThan(time(1))
  })
})

describe('braking', () => {
  it.each(routes.filter((r) => r.traps.length > 0).map((r) => [r.name, r] as const))(
    'the weakest brake still clears every corner of %s, and beats riding through',
    (_, layout) => {
      const heeded = solo(layout, worst, true)
      expect(heeded.dog.traps.results.filter((x) => !x.cleared)).toEqual([])
      // On the pads nothing slows a rider who keeps pedaling, so this is the fastest way to ignore the traps.
      const ignored = solo(layout, worst, false, false)
      expect(heeded.dog.finishedAt!).toBeLessThan(ignored.dog.finishedAt!)
    },
  )

  it('a stronger brake is needed for less of the Race', () => {
    expect(solo(sizzle, standardRider, true).walls).toBeLessThan(solo(sizzle, worst, true).walls)
  })
})

describe('the rest of a Race', () => {
  it('earns a card after the time the trait gives, not the standard one', () => {
    const race = createRace(1e6, 1, { rider: { ...standardRider, cardSeconds: 40 } })
    expect(run(race, 39, 1.1).hand).toHaveLength(0)
    expect(run(race, 41, 1.1).hand).toHaveLength(1)
  })

  it('less drag makes the rider faster alone, on the flat and on a Route', () => {
    const flat = (drag: number) => {
      const r = createRace(1e6, 1, { rider: { ...standardRider, drag } })
      return dogOf(run({ ...r, racers: [dogOf(r)] }, 60, 0.9)).speed
    }
    expect(flat(0.9)).toBeCloseTo(speedAt(0.9, 0.9), 2)
    expect(flat(0.9)).toBeGreaterThan(flat(1) * 1.02)
    const road = { ...sizzle, traps: [] }
    const onRoute = (drag: number) => solo(road, { ...standardRider, drag }, false).dog.finishedAt!
    expect(onRoute(0.9)).toBeLessThan(onRoute(1) * 0.99)
  })

  /** The rider and one rival in line, 3.4 m apart, after one step: who saves how much air drag. */
  const inLine = (traits: FieldTraits, dogAhead: boolean, card?: 'aero' | 'slipstream') => {
    const r = createRace(1e6, 1, traits)
    const at = (ahead: boolean) => ({ meters: ahead ? 1003.4 : 1000, speed: 14 })
    const engine = r.racers.find((x) => x.style === 'engine')!
    const racers = [
      { ...dogOf(r), ...at(dogAhead) },
      { ...engine, ...at(!dogAhead) },
    ]
    const active = card ? [{ id: card, until: 1e9 }] : []
    const [dog, rival] = stepRace({ ...r, racers, active }, 0.01, 0.9).racers
    return { dog: dog!.draft, rival: rival!.draft }
  }
  const drafter = { ...standardRider, saving: 0.36, lineSaving: 0.45 }
  const small = { ...standardRider, wake: 0.6 }

  it('Drafting saves more for whoever has it', () => {
    expect(inLine({ rider: drafter }, false).dog).toBeCloseTo(0.36)
    expect(inLine({ rider: drafter }, true).rival).toBeCloseTo(0.3)
    expect(inLine(engines(drafter), true).rival).toBeCloseTo(0.36)
  })

  it('Slipstream never saves more than the cap', () => {
    const most = inLine({ rider: { ...standardRider, saving: 0.45 } }, false, 'slipstream').dog
    expect(most).toBeCloseTo(0.6)
  })

  it('Aero wake shrinks the draft behind whoever has it, and stacks with Aero Tuck', () => {
    expect(inLine({ rider: small }, true).rival).toBeCloseTo(0.18)
    expect(inLine({ rider: small }, true, 'aero').rival).toBeCloseTo(0.09)
    expect(inLine({ rider: small }, false).dog).toBeCloseTo(0.3)
    expect(inLine(engines(small), false).dog).toBeCloseTo(0.18)
  })
})

describe('rival gear', () => {
  const wearing = (rig: Rig) =>
    [rig.bike, rig.head, rig.neck, rig.trail].filter((id) => id && item(id).tier > 0)

  it('starts level with a new rider, then adds a piece a Rank from tiers the rider can win', () => {
    const start = raceTraits(rigStats(newProfile().rig))
    const traits = fieldTraits(newProfile().rig, rivalRigs(1, 7))
    for (const { id } of createRace(5000, 1, {}, 10).racers.slice(1))
      expect(traits[id as RivalId]).toEqual(start)
    expect(traits.rider).toEqual(start)
    for (const [rank, pieces, tier] of [
      [2, 1, 1],
      [4, 3, 1],
      [5, 4, 2],
      [20, 4, 5],
      [25, 4, 5],
    ] as const) {
      for (const rig of Object.values(rivalRigs(rank, 7))) {
        expect(wearing(rig)).toHaveLength(pieces)
        expect(Math.max(...wearing(rig).map((id) => item(id!).tier))).toBe(tier)
      }
    }
  })

  it('suits how each one races, and works on real seeds', () => {
    for (const seed of [1, 1_797_000_000_000]) {
      const rigs = rivalRigs(20, seed)
      expect(rigStats(rigs.sparky).aero).toBeGreaterThanOrEqual(9)
      expect(rigStats(rigs.tread).cornering).toBeGreaterThanOrEqual(6)
      expect(rigStats(rigs.moxie).drafting).toBeGreaterThanOrEqual(9)
    }
  })

  it('lets the rider tell all nine rivals apart, whatever their gear', () => {
    const rigs = rivalRigs(20, 7)
    const looks = (Object.keys(rigs) as RivalId[]).map((id) => rivalLook(id, rigs[id]))
    expect(looks).toHaveLength(9)
    expect(new Set(looks.map((x) => x.dog)).size).toBe(9)
    expect(new Set(looks.map((x) => x.tint)).size).toBe(9)
  })

  it('makes a rival faster for the same watts, on the flat and on a Route', () => {
    const aero = engines({ ...standardRider, drag: 0.9 })
    const speed = (r: RaceState) => {
      const engine = r.racers.find((x) => x.style === 'engine')!
      const move = { kind: 'pull' as const, effort: 0.9, from: 0, least: 1e9, until: 1e9 }
      const alone = { ...engine, meters: 500, move }
      return run({ ...r, racers: [dogOf(r), alone] }, 40, 0).racers[1]!.speed
    }
    const road = { ...sizzle, traps: [], slopes: sizzle.slopes.map(() => 0) }
    expect(speed(createRace(1e6, 1, aero))).toBeGreaterThan(speed(createRace(1e6, 1)) * 1.02)
    expect(speed(createRouteRace(road, 1, rider, 1, false, aero))).toBeGreaterThan(
      speed(createRouteRace(road, 1, rider, 1)) * 1.02,
    )
  })
})
