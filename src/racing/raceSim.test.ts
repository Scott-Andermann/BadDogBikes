import { cardTuning, earn, type CardId } from './cards'
import { callout } from './raceDisplay'
import { routes } from '../race/routes'
import { drafting, speedAt } from './physics'
import {
  createRace,
  createRouteRace,
  dogOf,
  placeOf,
  playCard,
  standings,
  stepRace,
  type Racer,
  type RaceState,
} from './raceSim'
import { rideRace, steady, tactical } from './riders'
import { attacking } from './attacks'
import { field, tactics } from './tactics'

/** The Dog `gap` meters behind one NPC that holds `lead` (share of FTP) all day. */
function behindOne(gap: number, lead: number, hand: CardId[] = []): RaceState {
  const race = createRace(1e6, 1)
  const npc = race.racers.find((x) => x.style === 'engine')!
  const speed = speedAt(lead)
  return {
    ...race,
    hand,
    racers: [
      { ...dogOf(race), meters: 1000, speed },
      {
        ...npc,
        meters: 1000 + gap,
        speed,
        move: {
          kind: 'pull',
          effort: lead / npc.profile!.ftp,
          from: 0,
          least: 1e9,
          until: 1e9,
        },
      },
    ],
  }
}
const ride = (race: RaceState, seconds: number, effort: number): RaceState => {
  for (let i = 0; i < seconds * 10; i++) race = stepRace(race, 0.1, effort)
  return race
}
const gapTo = (race: RaceState) => race.racers[1]!.meters - dogOf(race).meters

describe('drafting in a Race', () => {
  it('holds a wheel at FTP speed with any watts from the draft up to riding alone', () => {
    for (const effort of [0.78, 0.9, 0.99]) {
      const gap = gapTo(ride(behindOne(3.4, 1), 60, effort))
      expect(gap).toBeGreaterThan(2)
      expect(gap).toBeLessThan(6)
    }
  })

  it('drops a rider who cannot pay for the draft', () => {
    expect(gapTo(ride(behindOne(3.4, 1), 60, 0.65))).toBeGreaterThan(15)
  })

  it.each(['a Region track', 'a narrow Route'])(
    'lets the following pack pass a stopped Dog on %s',
    (course) => {
      const layout = routes[0]!
      const race =
        course === 'a narrow Route'
          ? createRouteRace(
              { ...layout, widthMeters: 4.5, traps: [], slopes: layout.slopes.map(() => 0) },
              1,
              { ftp: 250, riderKg: 75 },
              1,
            )
          : createRace(8000, 1)
      const queued: RaceState = {
        ...race,
        t: 30,
        racers: race.racers.map((x, i) => ({
          ...x,
          meters: 500 - 3 * i,
          nextThink: 60,
          move: { ...x.move, until: 60 },
        })),
      }
      const after = ride(queued, 10, 0)
      expect(dogOf(after).meters).toBe(500)
      expect(placeOf(after, 'dog')).toBe(4)
    },
  )

  it('lets a rider pass who is stronger than the wheel ahead', () => {
    // The passed NPC then jumps on the Dog's wheel.
    expect(gapTo(ride(behindOne(3.4, 1), 60, 1.2))).toBeLessThan(-2)
  })
})

describe('cards', () => {
  const first = () => 0

  it('earns a card from 60 seconds above FTP, however they are split up', () => {
    let m = { hand: [] as CardId[], meter: 0 }
    for (let i = 0; i < 59; i++) {
      m = earn(m, 1.1, 1, first)
      m = earn(m, 1, 1, first)
    }
    expect(m.hand).toEqual([])
    expect(earn(m, 1.1, 1, first)).toEqual({ hand: ['aero'], meter: 0 })
  })

  it('leaves the card meter and hand empty throughout a cards-off Race', () => {
    const race = { ...createRace(1e6, 1), cardsEnabled: false }
    expect(ride(race, 75, 1.2)).toMatchObject({ hand: [], meter: 0, cardsPlayed: 0 })
    expect(ride(createRace(1e6, 1), 75, 1.2).hand).toHaveLength(1)
  })

  it('earns nothing with two cards in hand, and never draws one already held', () => {
    let m = { hand: ['aero'] as CardId[], meter: 59.5 }
    m = earn(m, 1.5, 1, first)
    expect(m.hand).toEqual(['aero', 'slipstream'])
    for (let i = 0; i < 90; i++) m = earn(m, 1.5, 1, first)
    expect(m).toEqual({ hand: ['aero', 'slipstream'], meter: 0 })
  })

  it('plays only a card that is held, and only once', () => {
    const race = behindOne(50, 0.9, ['aero'])
    expect(playCard(race, 'rocket-bone')).toBe(race)
    const played = playCard(race, 'aero')
    expect(played.hand).toEqual([])
    expect(playCard(played, 'aero')).toBe(played)
  })

  it('speeds the Dog up for 60 seconds and then stops', () => {
    const after = (seconds: number) =>
      dogOf(ride(playCard(behindOne(5000, 0.5, ['aero']), 'aero'), seconds, 0.9)).speed
    expect(after(55) / speedAt(0.9)).toBeCloseTo(cardTuning.aeroSpeed, 2)
    expect(after(90) / speedAt(0.9)).toBeCloseTo(1, 2)
  })

  it('keeps the Dog moving on Autopilot for 10 seconds at half the watts', () => {
    const race = playCard(behindOne(5000, 0.5, ['autopilot']), 'autopilot')
    const speed = dogOf(race).speed
    expect(dogOf(ride(race, 9.5, 0.3)).speed).toBeCloseTo(speed, 3)
    expect(dogOf(ride(race, 30, 0.3)).speed).toBeLessThan(speed * 0.9)
  })

  it('makes Squeaky Toy slow the rival just ahead, and the one behind when the Dog leads', () => {
    const race = createRace(1e6, 1)
    const at = (...meters: number[]) => ({
      ...race,
      hand: ['squeaky-toy' as const],
      racers: race.racers.map((x, i) => ({ ...x, meters: meters[i]! })),
    })
    const target = (r: RaceState) =>
      r.racers.findIndex((x) => x.id === playCard(r, 'squeaky-toy').active[0]!.target)
    expect(target(at(100, 180, 130, 90))).toBe(2)
    expect(target(at(100, 60, 20, 90))).toBe(3)
  })

  it('makes a rival work harder to follow an Aero Tuck', () => {
    const chased = (hand: CardId[]) => {
      let race: RaceState = behindOne(-3.4, 1, hand)
      race = {
        ...race,
        racers: race.racers.map((x) =>
          x.style ? { ...x, move: { ...x.move, kind: 'sit', effort: 0.9 } } : x,
        ),
      }
      return ride(hand.length ? playCard(race, 'aero') : race, 40, 1).racers[1]!.effort
    }
    expect(chased(['aero'])).toBeGreaterThan(chased([]) + 0.1)
  })
})

/** The rider on the front with Nova on its wheel, a kilometer clear of the other two. */
function away(seed = 1): RaceState {
  const race = createRace(1e5, seed)
  const nova = field.sitter[1]
  // The sitter goes first, so giving it Nova's name can't leave two riders sharing one.
  const [first, second, third] = race.racers
    .slice(1)
    .sort((x, y) => Number(y.style === 'sitter') - Number(x.style === 'sitter'))
  return {
    ...race,
    t: 200,
    racers: [
      { ...dogOf(race), meters: 2000, speed: 13 },
      {
        ...first!,
        id: nova.id,
        name: nova.name,
        style: 'sitter',
        profile: nova,
        meters: 1996.6,
        speed: 13,
        nextThink: 200,
      },
      { ...second!, meters: 1000, nextThink: 200 },
      { ...third!, meters: 996.6, nextThink: 200 },
    ],
  }
}

describe('riding away with an NPC', () => {
  it('takes turns with the rider and never attacks them', () => {
    let s = away()
    let led = 0
    for (let i = 0; i < 1200; i++) {
      s = stepRace(s, 0.1, 1)
      const npc = s.racers[1]!
      if (!npc.inBreakaway) continue
      expect(['attack', 'surge']).not.toContain(npc.move.kind)
      if (npc.meters > dogOf(s).meters) led++
    }
    expect(led).toBeGreaterThan(100)
  })

  /** Every state the deal passes through while the rider pedals as `effort` says. */
  const deals = (seed: number, effort: (s: RaceState) => number) => {
    let s = away(seed)
    const states = new Set<string>()
    for (let i = 0; i < 1800; i++) {
      s = stepRace(s, 0.1, effort(s))
      if (s.racers[1]!.deal) states.add(s.racers[1]!.deal!.state)
    }
    return states
  }

  it('stops pulling for a rider who only sits on', () => {
    const wheelsucker = (s: RaceState) => (dogOf(s).meters > s.racers[1]!.meters ? 0 : 0.95)
    expect(deals(1, wheelsucker)).toContain('refusing')
  })

  it('never stops pulling for a rider who holds a steady effort', () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(deals(seed, () => 1)).not.toContain('refusing')
  })

  it('stops pulling for a rider who coasts on the front', () => {
    const coaster = (s: RaceState) => (dogOf(s).meters > s.racers[1]!.meters ? 0.5 : 0.95)
    expect(deals(1, coaster)).toContain('refusing')
  })

  it.each(['engine', 'sitter'] as const)(
    'gets an %s past the rider to take turns on a 12 m road',
    (style) => {
      const race = createRace(1e5, 1, {}, 4, 12)
      const npc = race.racers.find((x) => x.style === style)!
      const others = race.racers.slice(1).filter((x) => x !== npc)
      const place = (x: Racer, meters: number): Racer => ({
        ...x,
        meters,
        lateral: 1.1,
        speed: 13,
        nextThink: 200,
      })
      let s: RaceState = {
        ...race,
        t: 200,
        racers: [
          place(dogOf(race), 2000),
          place(npc, 1996.6),
          place(others[0]!, 1000),
          place(others[1]!, 996.6),
        ],
      }
      let together = 0,
        led = 0
      for (let i = 0; i < 6000; i++) {
        s = stepRace(s, 0.1, 1)
        if (!s.racers[1]!.inBreakaway) continue
        together++
        if (s.racers[1]!.meters > dogOf(s).meters) led++
      }
      expect(together).toBeGreaterThan(3000)
      expect(led / together).toBeGreaterThan(0.25)
    },
  )

  it('does not make an NPC wait to attack after the partnership ends', () => {
    const start = away()
    const breaking = { kind: 'break' as const, from: 200, least: 200, until: 200, effort: 1.08 }
    let s: RaceState = {
      ...start,
      raceMeters: 3020,
      racers: start.racers.map((x, i) =>
        i === 1 ? { ...x, move: { ...breaking, inBreak: true } } : x,
      ),
    }
    s = ride(s, 10, 1)
    const npc = s.racers[1]!
    expect(npc.meters).toBeGreaterThan(s.raceMeters - tactics.truce)
    expect(npc.move.inBreak).toBeFalsy()
    expect(npc.lastAttackEnd).toBe(-999)
  })

  /** Seeded Races where the NPC is dropped 45 m for `seconds` mid-partnership, then put back on the wheel. */
  const regroups = [1, 2, 3, 4, 5].flatMap((seed) =>
    [2, 5, 9].map((seconds) => ({ seed, seconds })),
  )
  const place = (s: RaceState, behind: number): RaceState => ({
    ...s,
    racers: s.racers.map((x, i) => (i === 1 ? { ...x, meters: dogOf(s).meters - behind } : x)),
  })
  const regrouped = (seed: number, seconds: number) => {
    let s = ride(away(seed), 30, 1)
    expect(s.racers[1]!.deal?.state).toBe('working')
    for (let i = 0; i < seconds * 10; i++) s = stepRace(place(s, 45), 0.1, 1)
    return place(s, drafting.wheel)
  }
  /** Each call-out as it first comes up over the next `seconds`. */
  const heard = (s: RaceState, seconds: number) => {
    const said: string[] = []
    let last: string | null = null
    for (let i = 0; i < seconds * 10; i++) {
      s = stepRace(s, 0.1, 1)
      const now = callout(s)
      if (now && now !== last) said.push(now)
      last = now
    }
    return said
  }

  it('says nothing when a partner is back after a short gap', () => {
    for (const { seed, seconds } of regroups)
      expect({ seed, seconds, said: heard(regrouped(seed, seconds), 30) }).toEqual({
        seed,
        seconds,
        said: [],
      })
  })

  it.each([
    [
      'spent Legs',
      (s: RaceState) => ({
        ...s,
        racers: s.racers.map((x, i) => (i === 1 ? { ...x, legs: 0.1 } : x)),
      }),
    ],
    [
      'the finish coming up',
      (s: RaceState) => ({ ...s, raceMeters: dogOf(s).meters + tactics.truce }),
    ],
  ])('still says once that a partner back from a gap stops helping for %s', (_, end) => {
    for (const { seed, seconds } of regroups) {
      const said = heard(end(regrouped(seed, seconds)), 30)
      expect(said.filter((x) => x.endsWith('stops helping'))).toHaveLength(1)
      expect(said.filter((x) => x.endsWith('is working with you'))).toHaveLength(0)
    }
  })

  it('rides on without a rider who stops', () => {
    let s = ride(away(), 20, 1)
    s = ride(s, 30, 0)
    expect(s.racers[1]!.meters - dogOf(s).meters).toBeGreaterThan(drafting.reach)
    expect(s.racers[1]!.deal).toBeNull()
  })
})

describe('whole Races', () => {
  const lap = 8003
  const seeds = Array.from({ length: 40 }, (_, i) => (i + 1) * 7919)

  it('gives the same Race for the same seed, and a different one otherwise', () => {
    const once = rideRace(2000, 5, tactical).race
    expect(rideRace(2000, 5, tactical).race).toEqual(once)
    expect(rideRace(2000, 6, tactical).race.racers).not.toEqual(once.racers)
  })

  it('uses each named engine’s own FTP and durability for the same attack', () => {
    const engines = seeds.map((seed) =>
      createRace(lap, seed).racers.find((x) => x.style === 'engine')!,
    )
    const tread = engines.find((x) => x.name === 'Tread')!
    const biscuit = engines.find((x) => x.name === 'Biscuit')!
    const afterAttack = (x: typeof tread) =>
      stepRace(
        {
          ...createRace(lap, 1),
          racers: [
            {
              ...x,
              nextThink: 30,
              move: { kind: 'attack', from: 0, least: 30, until: 30, effort: 1.5 },
            },
          ],
        },
        1,
        0,
      ).racers[0]!
    const stronger = afterAttack(tread)
    const moreDurable = afterAttack(biscuit)
    expect(stronger.effort).toBeGreaterThan(moreDurable.effort)
    expect(moreDurable.legs).toBeGreaterThan(stronger.legs)
    for (const engine of engines)
      expect(engine.profile).toEqual(engine.name === tread.name ? tread.profile : biscuit.profile)
  })

  it('ranks finishers by time at the line, then everyone else by distance', () => {
    const race = createRace(1000, 1)
    const set = [
      { finishedAt: 80.2, meters: 1001 },
      { finishedAt: 80.1, meters: 1000.5 },
      { finishedAt: null, meters: 950 },
      { finishedAt: null, meters: 990 },
    ]
    const r = { ...race, racers: race.racers.map((x, i) => ({ ...x, ...set[i]! })) }
    expect(placeOf(r, 'dog')).toBe(2)
    expect(standings(r).map((x) => x.meters)).toEqual([1000.5, 1001, 990, 950])
  })

  it('makes an NPC that empties its legs ease off until they come back', () => {
    let race = behindOne(400, 1.5)
    race = {
      ...race,
      racers: race.racers.map((x) =>
        x.style ? { ...x, legs: 0.1, move: { ...x.move, kind: 'attack' } } : x,
      ),
    }
    const most = tactics.tiredCap * race.racers[1]!.profile!.ftp + 1e-9
    race = ride(race, 30, 0)
    expect(race.racers[1]!.tired).toBe(true)
    for (let i = 0; i < 600 && race.racers[1]!.tired; i++) {
      expect(race.racers[1]!.effort).toBeLessThanOrEqual(most)
      race = ride(race, 1, 0)
    }
    expect(race.racers[1]!.tired).toBe(false)
    expect(race.racers[1]!.legs).toBeGreaterThanOrEqual(0.3)
  })

  it('rewards drafting and timing over riding alone at the same watts, and lets every style win', () => {
    const alone = seeds.map((seed) => rideRace(lap, seed, steady(0.975)))
    const smart = seeds.map((seed) => rideRace(lap, seed, tactical))
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    const wins = (logs: typeof smart) => logs.filter((l) => placeOf(l.race, 'dog') === 1).length
    expect(mean(smart.map((l) => l.meanEffort))).toBeLessThan(0.975)
    expect(wins(alone)).toBeLessThanOrEqual(2)
    expect(wins(smart)).toBeGreaterThanOrEqual(7)
    expect(wins(smart)).toBeLessThanOrEqual(28)
    expect(new Set(smart.map((l) => standings(l.race)[0]!.style ?? 'dog'))).toEqual(
      new Set(['dog', 'attacker', 'engine', 'sitter']),
    )
  })

  it('has an attack in every Race, but never in the neutral start', () => {
    for (const seed of seeds) {
      let attacks = 0
      rideRace(lap, seed, tactical, (r) => {
        for (const x of r.racers)
          if (x.style && x.move.kind === 'attack') {
            attacks++
            expect(x.meters).toBeGreaterThan(tactics.neutralMeters)
          }
      })
      expect(attacks).toBeGreaterThan(0)
    }
  })
})

/** Three NPCs in a line with the rider third, settled into a flat 6 m road, then given `legs`. */
function pack(seed: number, legs: number): RaceState {
  const race = createRace(1e5, seed, {}, 4, 6)
  const [a, b, c] = race.racers.slice(1)
  const start: RaceState = {
    ...race,
    t: 200,
    racers: [dogOf(race), a!, b!, c!].map((x, i) => ({
      ...x,
      meters: 2000 - [2, 0, 1, 3][i]! * drafting.wheel,
      lateral: 1.1,
      speed: speedAt(0.8),
      lastAttackEnd: 200,
      nextThink: 200 + i,
    })),
  }
  const settled = ride(start, 30, 0.8)
  return { ...settled, racers: settled.racers.map((x) => (x.style ? { ...x, legs } : x)) }
}
const covering = (r: RaceState) => r.racers.filter((x) => x.move.kind === 'cover')

/** The rider goes at 1.6 for `seconds`, with `watch` seeing every step. */
const goes = (r: RaceState, seconds: number, watch: (s: RaceState) => void = () => {}) => {
  for (let i = 0; i < seconds * 10; i++) watch((r = stepRace(r, 0.1, 1.6)))
  return r
}

describe('answering an Attack', () => {
  const ten = Array.from({ length: 10 }, (_, i) => i + 1)
  it('has a fresh NPC on the rider’s wheel 10 seconds into most Attacks', () => {
    let followed = 0
    let covered = 0
    for (const seed of ten) {
      let cover = false
      const after = goes(pack(seed, 1), 10, (s) => (cover ||= covering(s).length > 0))
      if (cover) covered++
      if (
        after.racers.some(
          (x) => x.style && Math.abs(x.meters - dogOf(after).meters) <= drafting.reach,
        )
      )
        followed++
    }
    // With nobody answering about half still have someone there, where the rider can't get clear.
    expect(followed).toBeGreaterThanOrEqual(8)
    // That is what answering adds: nobody covers without it.
    expect(covered).toBeGreaterThanOrEqual(6)
  })

  it('lets a rider go when the field is spent', () => {
    let spotted = 0
    for (const seed of ten) {
      const after = goes(pack(seed, 0.3), 6)
      if (dogOf(after).attack) spotted++
      expect(covering(after)).toEqual([])
    }
    expect(spotted).toBeGreaterThan(0)
  })

  it('does not have an NPC chase within 15 seconds of declining', () => {
    let declines = 0
    for (const seed of ten) {
      const until = new Map<string, number>()
      goes(pack(seed, 1), 30, (s) => {
        for (const answer of dogOf(s).attack?.answers ?? [])
          if (answer.going === false && !until.has(answer.id)) {
            until.set(answer.id, s.t + 15)
            declines++
          }
        for (const x of s.racers)
          if (s.t < (until.get(x.id) ?? 0)) expect(x.move.kind).not.toBe('chase')
      })
    }
    expect(declines).toBeGreaterThan(0)
  })

  it.each([
    ['the attacker eases', 0.6, (s: RaceState) => s],
    [
      'the attacker is too far gone to see',
      1.6,
      (s: RaceState) => ({
        ...s,
        racers: s.racers.map((x) =>
          x.style ? x : { ...x, meters: x.meters + tactics.giveUpGap + 50 },
        ),
      }),
    ],
    [
      'the Legs run out',
      1.6,
      (s: RaceState) => ({
        ...s,
        racers: s.racers.map((x) => (x.style ? { ...x, legs: tactics.breakLegs } : x)),
      }),
    ],
  ])('stops covering once %s', (_, effort, change) => {
    let s = pack(1, 1)
    for (let i = 0; i < 60 && covering(s).length === 0; i++) s = stepRace(s, 0.1, 1.6)
    expect(covering(s).length).toBeGreaterThan(0)
    // Long enough for an eased Attack to end, and well short of the longest a cover lasts.
    expect(covering(ride(s, 8, 1.6)).length).toBeGreaterThan(0)
    s = ride(change(s), 8, effort)
    expect(covering(s)).toEqual([])
  })

  it('sees an Attack up a climb, where everyone is slow', () => {
    const layout = routes[0]!
    let s = createRouteRace(
      { ...layout, traps: [], slopes: layout.slopes.map(() => 0.08) },
      1,
      { ftp: 250, riderKg: 75 },
      1,
    )
    s = ride(s, 60, 0.9)
    expect(dogOf(s).attack).toBeNull()
    let attacked = false
    goes(s, 20, (next) => (attacked ||= attacking(dogOf(next))))
    expect(attacked).toBe(true)
  })

  it('does not count the push out of a corner as pulling away', () => {
    const exit = 430
    const layout = {
      ...routes[0]!,
      lengthMeters: 800,
      stepMeters: 10,
      slopes: Array<number>(80).fill(0),
      traps: [
        { id: 'trap-1', brakeMeters: 300, cornerMeters: 400, exitMeters: exit, targetKmh: 22 },
      ],
    }
    const race = createRouteRace(layout, 3, { ftp: 250, riderKg: 75 }, 1)
    /** The rider this far past the exit of the corner it just took, much faster than the rider beside it. */
    const burst = (past: number) => {
      const [dog, npc] = race.racers
      const meters = exit + past
      const results = [{ index: 0, cleared: true, speedKmh: 22, at: 99 }]
      const s: RaceState = {
        ...race,
        t: 100,
        racers: [
          { ...dog!, meters, speed: 14, traps: { ...dog!.traps, next: 1, results } },
          { ...npc!, meters: meters - drafting.wheel, speed: 10 },
        ],
      }
      return dogOf(stepRace(s, 0.1, 0.9)).burst
    }
    expect(burst(tactics.cornerRun - 10)).toBeNull()
    expect(burst(tactics.cornerRun + 10)).not.toBeNull()
  })

  it('sees no Attack in a steady ride through corners', () => {
    let s = createRouteRace(routes[0]!, 1, { ftp: 250, riderKg: 75 }, 1)
    for (let i = 0; i < 3000; i++) {
      s = stepRace(s, 0.1, 0.9)
      expect(dogOf(s).attack).toBeNull()
    }
  })
})

/**
 * NPCs together `gap` meters behind the rider, who is away from them. Every NPC is a fresh engine,
 * willing to work.
 */
function chased(gap: number, npcs = 3, width = 0, seed = 1): RaceState {
  const race = createRace(1e5, seed, {}, npcs + 1, width)
  const engine = field.engine[0]
  const place = (x: Racer, meters: number): Racer => ({
    ...x,
    meters,
    speed: 13,
    ...(width && { lateral: 1.1, file: 1.1 }),
  })
  return {
    ...race,
    t: 200,
    racers: race.racers.map((x, i) =>
      i === 0
        ? place(x, 2000)
        : {
            ...place(x, 2000 - gap - (i - 1) * drafting.wheel),
            style: 'engine',
            profile: { ...engine, id: x.profile!.id },
            chase: {
              works: true,
              gap,
              since: 200,
              gaveUp: false,
              began: 200,
              tail: 'dog',
              gone: null,
            },
          },
    ),
  }
}
const head = (s: RaceState) => s.racers.slice(1).reduce((a, b) => (b.meters > a.meters ? b : a))

describe('a chase', () => {
  /** Seconds each NPC heads the chase, over two minutes behind a rider too strong to catch. */
  const headSeconds = (width: number) => {
    let s = chased(100, 3, width)
    const seconds: Record<string, number> = {}
    const backed = new Set<string>()
    let was = ''
    for (let i = 0; i < 1200; i++) {
      s = stepRace(s, 0.1, 1.2)
      if (s.racers[1]!.chase?.gaveUp || !s.racers[0]!.inBreakaway) break
      const lead = head(s).id
      seconds[lead] = (seconds[lead] ?? 0) + 0.1
      const last = s.racers.slice(1).reduce((a, b) => (b.meters < a.meters ? b : a)).id
      if (was && last === was) backed.add(last)
      if (lead !== was && seconds[lead]! > 5) was = lead
    }
    return { seconds: Object.values(seconds), backed }
  }

  it.each([0, 12])('is shared, the head swinging off to the back (width %i)', (width) => {
    const { seconds, backed } = headSeconds(width)
    const total = seconds.reduce((a, b) => a + b)
    expect(seconds.filter((x) => x >= 5).length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...seconds) / total).toBeLessThanOrEqual(0.6)
    expect(backed.size).toBeGreaterThan(0)
  })

  it('has an NPC come past a rider who has headed it for a turn', () => {
    const start = chased(100)
    // One NPC is up the road, and the rider heads the other two.
    let s: RaceState = {
      ...start,
      racers: start.racers.map((x, i) => ({
        ...x,
        meters: [1900, 2000, 1896.6, 1893.2][i]!,
        chase: i === 1 ? null : x.chase,
        ...(i === 1 && { effort: 1.6, move: { ...x.move, kind: 'pull', least: 1e9, until: 1e9 } }),
      })),
    }
    let passed = false
    for (let i = 0; i < 600 && !passed; i++) {
      s = stepRace(s, 0.1, 1)
      passed = s.racers.slice(2).some((x) => x.meters > dogOf(s).meters + 1)
    }
    expect(passed).toBe(true)
  })

  it('makes no chasing effort within 30 seconds of giving up', () => {
    let s = chased(200)
    for (let i = 0; i < 1200; i++) {
      s = stepRace(s, 0.1, 1.6)
      if (i < 300) continue
      for (const npc of s.racers.slice(1)) {
        expect(npc.chase!.gaveUp).toBe(true)
        expect(['work', 'chase']).not.toContain(npc.move.kind)
        expect(npc.move.inChase).toBeFalsy()
      }
    }
  })

  it.each([
    ['in one file', 0],
    ['in another file from those ahead', 6],
  ])('has a lone rider who has given up race on for its place, %s', (_, width) => {
    const start = chased(250, 1, width)
    const nova = field.sitter[1]
    let s = {
      ...start,
      // A Race has at least four riders, so the others are taken out.
      racers: start.racers.slice(0, 2).map((x) =>
        x.style
          ? {
              ...x,
              style: nova.style,
              profile: nova,
              ...(width && { lateral: -1.1, file: -1.1 }),
            }
          : x,
      ),
    }
    let softest = Infinity
    for (let i = 0; i < 2000; i++) {
      s = stepRace(s, 0.1, 1)
      const [, npc] = s.racers
      expect(npc!.chase!.gaveUp).toBe(true)
      if (i > 100) softest = Math.min(softest, npc!.effort / npc!.profile!.ftp)
    }
    // Not the dawdle of one who has swung off the front of a group.
    expect(softest).toBeGreaterThan(0.85)
  })

  it('has one that will not work ride on while the rider is boxed in behind it', () => {
    const start = chased(80, 3, 6)
    const [dog, head, beside, clear] = start.racers
    const chase = {
      works: false,
      gap: 80,
      since: start.t,
      began: start.t,
      gaveUp: false,
      tail: clear!.id,
      gone: null,
    }
    // One clear; at the head of the rest, one with the rider on its wheel and another alongside.
    const place = (x: Racer, meters: number, lateral: number): Racer => ({
      ...x,
      meters,
      lateral,
      file: lateral,
      chase,
    })
    let s = {
      ...start,
      racers: [
        place(dog!, 1916.6, 1.1),
        place(head!, 1920, 1.1),
        place(beside!, 1919, -1.1),
        { ...clear!, meters: 2000 },
      ],
    }
    s = ride(s, 3, 1.2)
    const [, npc] = s.racers
    expect(npc!.effort / npc!.profile!.ftp).toBeGreaterThanOrEqual(tactics.racePace - 1e-9)
  })

  it.each(['a flat road', 'a Route with corners'])(
    'never has a chaser past its own sprint on %s',
    (course) => {
      const layout = routes.find((x) => x.id === 'route-crit')!
      const flat = chased(60)
      let s =
        course === 'a flat road'
          ? flat
          : {
              ...createRouteRace(layout, 8, { ftp: 250, riderKg: 75 }, 1),
              t: 200,
              racers: flat.racers,
            }
      let chasing = 0
      for (let i = 0; i < 900; i++) {
        s = stepRace(s, 0.1, 1.3)
        for (const npc of s.racers.slice(1)) {
          if (!npc.move.inChase && npc.move.kind !== 'chase') continue
          chasing++
          expect(npc.effort / npc.profile!.ftp).toBeLessThanOrEqual(npc.profile!.sprint + 1e-9)
        }
      }
      expect(chasing).toBeGreaterThan(0)
    },
  )

  it('drops the chase turn from a move ended by the finish coming up', () => {
    let s = ride(chased(100), 10, 1.3)
    expect(s.racers.some((x) => x.move.inChase)).toBe(true)
    s = stepRace({ ...s, raceMeters: dogOf(s).meters + tactics.truce - 200 }, 0.1, 1.3)
    expect(s.racers.some((x) => x.move.inChase)).toBe(false)
  })
})

describe('the chase call-outs', () => {
  /** Call-outs as each first comes up, over `seconds` with the rider in the chasing group. */
  const heard = (s: RaceState, seconds: number) => {
    const said: string[] = []
    let last: string | null = null
    for (let i = 0; i < seconds * 10; i++) {
      s = stepRace(s, 0.1, 0.9)
      const now = callout(s)
      if (now && now !== last && /chas|pull/.test(now)) said.push(now)
      last = now
    }
    return said
  }
  /** One NPC up the road, the rider and two others behind it. */
  const dropped = (works: boolean): RaceState => {
    const start = chased(100)
    return {
      ...start,
      racers: start.racers.map((x, i) => ({
        ...x,
        meters: [1896.6, 2000, 1900, 1893.2][i]!,
        chase: i === 1 ? null : { ...start.racers[2]!.chase!, works },
        ...(i === 1 && {
          profile: { ...x.profile!, ftp: 1.5, durability: 1e6 },
          move: { ...x.move, kind: 'pull', effort: 1, least: 1e9, until: 1e9 },
        }),
      })),
    }
  }

  it('says once that they are chasing while the workers take turns', () => {
    const said = heard(dropped(true), 20)
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(/chasing$/)
  })

  it('says after 10 seconds that nobody will pull', () => {
    expect(heard(dropped(false), 9)).toEqual([])
    expect(heard(dropped(false), 18)).toEqual(['Nobody will pull'])
  })
})
