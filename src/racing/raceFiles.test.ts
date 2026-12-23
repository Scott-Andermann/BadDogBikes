import { routeById } from '../race/routes'

import { createRace, createRouteRace, raceOver, settleRace, standings, stepRace } from './raceSim'

test('a ten-rider wide grid starts in five rows, with two distinct positions in each row', () => {
  const { racers } = createRace(1000, 7, {}, 10, 12)
  expect(racers.map((x) => x.meters + 0)).toEqual([
    0, 0, -3.4, -3.4, -6.8, -6.8, -10.2, -10.2, -13.6, -13.6,
  ])
  expect(new Set(racers.slice(0, 2).map((x) => x.lateral)).size).toBe(2)
  expect(racers[0]!.id).toBe('dog')
})

test('both grid files get a wheel while the riders beside each other at the front get no Draft', () => {
  const race = stepRace(createRace(1000, 7, {}, 4, 12), 0.1, 0.85)
  expect(race.racers.slice(0, 2).map((x) => x.draft)).toEqual([0, 0])
  expect(race.racers.slice(2).every((x) => x.draft >= 0.3)).toBe(true)
})

function blockedPack(width: number): ReturnType<typeof createRace> {
  const r = createRace(500, 7, {}, 4, width)
  return {
    ...r,
    racers: r.racers.map((x, i) => ({
      ...x,
      meters: [94, 98, 98, 82][i]!,
      speed: 12,
      effort: 0.75,
      lateral: [1.1, 1.1, -1.1, -1.1][i]!,
      move: { kind: 'pull' as const, from: 0, least: 100, until: 100, effort: 0.75 },
      nextThink: 100,
    })),
  }
}

test('a faster rider passes both files on the outside and merges ahead', () => {
  let race = blockedPack(12)
  let passedOutside = false
  for (let i = 0; i < 120; i++) {
    race = stepRace(race, 0.1, 2)
    const [dog, ...rivals] = race.racers

    if (Math.abs(dog!.lateral!) > 2) {
      expect(dog!.draft).toBe(0)
      passedOutside ||= rivals.slice(0, 2).every((x) => dog!.meters > x.meters)
    }
  }
  expect(passedOutside).toBe(true)
  expect(Math.abs(race.racers[0]!.lateral!)).toBeLessThan(2)
})

test('with just two files, a faster rider waits until a file opens', () => {
  let race = blockedPack(6)
  for (let i = 0; i < 20; i++) {
    race = stepRace(race, 0.1, 2)
    const [dog, first, second] = race.racers
    expect(dog!.meters).toBeLessThan(Math.min(first!.meters, second!.meters))
    expect(Math.abs(dog!.lateral!)).toBeLessThan(2)
  }
  race = {
    ...race,
    racers: race.racers.map((x, i) => (i === 2 ? { ...x, meters: x.meters + 25 } : x)),
  }
  let opened = false
  for (let i = 0; i < 40; i++) {
    race = stepRace(race, 0.1, 2)
    opened ||= race.racers[0]!.lateral === -1.1
  }
  expect(opened).toBe(true)
})

test('a pack merges before a narrowing and a Speed Trap, then reopens both files', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 400,
    climbMeters: 0,
    stepMeters: 400,
    slopes: [0],
    widthSections: [{ fromMeters: 90, toMeters: 130, widthMeters: 4 }],
    traps: [{ id: 'bend', brakeMeters: 215, cornerMeters: 240, exitMeters: 260, targetKmh: 70 }],
  }
  const start = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  let race = start
  let replay = start
  const visited = new Set<string>()
  for (let i = 0; i < 850 && !raceOver(race); i++) {
    race = stepRace(race, 0.1, 1)
    replay = stepRace(replay, 0.1, 1)
    expect(race).toEqual(replay)
    for (const x of race.racers) {
      if (x.meters >= 90 && x.meters < 130) {
        visited.add('narrow section')
        expect(x.lateral).toBe(0)
      }
      if (x.meters >= 215 && x.meters < 260) {
        visited.add('trap')
        expect(x.lateral).toBe(0)
      }
      if (x.meters > 260 && x.lateral !== 0) visited.add('reopened')
      for (const other of race.racers) {
        if (other === x || other.finishedAt !== null || x.finishedAt !== null) continue
        expect(
          Math.abs(other.meters - x.meters) >= 3.39 || Math.abs(other.lateral! - x.lateral!) >= 2,
        ).toBe(true)
      }
    }
  }
  expect([...visited]).toEqual(['narrow section', 'trap', 'reopened'])
  expect(standings(settleRace(race)).every((x) => x.finishedAt !== null)).toBe(true)
})

test('an entirely narrow Route races as it did before two files', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 4.5,
    lengthMeters: 400,
    climbMeters: 0,
    stepMeters: 400,
    slopes: [0],
    traps: [],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  for (let i = 0; i < 200; i++) race = stepRace(race, 0.1, 1)
  // Recorded from the single-file sim, before this branch met #105, so two files leave a narrow road as it was.
  expect(race.racers.map((x) => [x.id, +x.meters.toFixed(3), +x.speed.toFixed(3)])).toEqual([
    ['dog', 125.544, 8.621],
    ['rocket', 122.144, 8.609],
    ['biscuit', 126.718, 10.153],
    ['moxie', 116.131, 9.159],
  ])
})

test('a rider stopped at a narrowing can merge into an exactly wheel-sized gap', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 700,
    climbMeters: 0,
    stepMeters: 700,
    slopes: [0],
    traps: [],
    widthSections: [{ fromMeters: 498.9, toMeters: 550, widthMeters: 4 }],
  }
  const race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  race.racers[0] = { ...race.racers[0]!, meters: 498.89, lateral: 1.1 }
  race.racers[1] = { ...race.racers[1]!, meters: 495.49, lateral: 0 }
  let next = race
  for (let i = 0; i < 20; i++) next = stepRace(next, 0.1, 1)
  expect(next.racers[0]!.lateral).toBe(0)
  expect(next.racers[0]!.meters).toBeGreaterThan(500)
})

test('a rider finishing a Spill waits for a passing wheel to clear before rejoining', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 400,
    climbMeters: 0,
    stepMeters: 400,
    slopes: [0],
    traps: [{ id: 'bend', brakeMeters: 80, cornerMeters: 100, exitMeters: 150, targetKmh: 30 }],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  const dog = race.racers[0]!
  race.racers[0] = {
    ...dog,
    lateral: 0,
    meters: 110,
    speed: 5,
    traps: {
      ...dog.traps,
      next: 1,
      spill: { kind: 'fishtail', trapIndex: 0, from: 10, to: 5, age: 0.95, repair: 0 },
    },
  }
  race.racers[1] = {
    ...race.racers[1]!,
    lateral: 0,
    meters: 108,
    speed: 12,
    effort: 0.9,
    traps: { ...race.racers[1]!.traps, next: 1 },
  }
  race = stepRace(race, 0.1, 1)
  expect(race.racers[0]!.traps.spill).toBeTruthy()
  const passing = race.racers[1]!.meters
  for (let i = 0; i < 30; i++) race = stepRace(race, 0.1, 1)
  expect(race.racers[0]!.traps.spill).toBeFalsy()
  expect(race.racers[1]!.meters).toBeGreaterThan(passing + 10)
})

test('the bundled Crit and Sizzle courses use their authored road widths', () => {
  const rider = { ftp: 250, riderKg: 75 }
  const crit = createRouteRace(routeById('route-crit')!, 1, rider, 7)
  const sizzle = createRouteRace(routeById('route-sizzle')!, 1, rider, 7)
  expect(crit.racers[0]!.meters).toBe(crit.racers[1]!.meters)
  expect(sizzle.racers[1]!.meters).toBe(-3.4)
})

test('a loop starts single file if a narrowing is under the back rows before the line', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    loop: true,
    lengthMeters: 400,
    climbMeters: 0,
    stepMeters: 400,
    slopes: [0],
    traps: [],
    widthSections: [{ fromMeters: 375, toMeters: 397, widthMeters: 4 }],
  }
  const race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7, false, {}, 10)
  expect(race.racers.every((x) => x.lateral === 0)).toBe(true)
  expect(race.racers.at(-1)!.meters).toBeCloseTo(-30.6)
})

test('the pack merges before real braking when it starts upstream of the painted approach', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 450,
    climbMeters: 0,
    stepMeters: 450,
    slopes: [0],
    traps: [{ id: 'bend', brakeMeters: 275, cornerMeters: 300, exitMeters: 350, targetKmh: 30 }],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  race.racers = race.racers.map((x) => ({ ...x, meters: x.meters + 25, speed: 17 }))
  for (let i = 0; i < 180; i++) {
    race = stepRace(race, 0.1, 1.4)
    const dog = race.racers[0]!
    if (dog.traps.brakingSince !== null) {
      expect(dog.meters).toBeLessThan(250)
      expect(dog.lateral).toBe(0)
      return
    }
  }
  throw new Error('The Dog did not reach the real braking point')
})

test('two riders recovering from Spills in the same tick rejoin with wheel clearance', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 400,
    climbMeters: 0,
    stepMeters: 400,
    slopes: [0],
    traps: [{ id: 'bend', brakeMeters: 80, cornerMeters: 100, exitMeters: 150, targetKmh: 30 }],
  }
  const race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  for (const i of [0, 1]) {
    const rider = race.racers[i]!
    race.racers[i] = {
      ...rider,
      lateral: 0,
      meters: 110 - 2 * i,
      speed: 5,
      traps: {
        ...rider.traps,
        next: 1,
        spill: { kind: 'fishtail', trapIndex: 0, from: 10, to: 5, age: 0.95, repair: 0 },
      },
    }
  }
  const next = stepRace(race, 0.1, 1)
  expect(next.racers[0]!.traps.spill).toBeFalsy()
  expect(next.racers[1]!.traps.spill).toBeTruthy()
})

test('riders caught abreast at the braking point ease up to merge before braking', () => {
  const layout = {
    id: 'test',
    name: 'Test',
    widthMeters: 12,
    lengthMeters: 450,
    climbMeters: 0,
    stepMeters: 450,
    slopes: [0],
    traps: [{ id: 'bend', brakeMeters: 275, cornerMeters: 300, exitMeters: 350, targetKmh: 30 }],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  race.racers = race.racers.map((x, i) => ({ ...x, meters: i < 2 ? 146.822222 : 116, speed: 17 }))
  for (let i = 0; i < 200; i++) {
    race = stepRace(race, 0.1, 2, 90)
    const dog = race.racers[0]!
    // A crossing under way at the braking point finishes within half a second.
    if (dog.traps.brakingSince !== null && race.t - dog.traps.brakingSince >= 0.5) {
      expect(dog.lateral).toBe(0)
      return
    }
  }
  throw new Error('The Dog failed to merge and resume riding into the Speed Trap')
})

test('riders on different laps keep clearance when sharing the same physical file', () => {
  const layout = routeById('route-crit')!
  const race = createRouteRace(layout, 3, { ftp: 250, riderKg: 75 }, 7)
  const lap = layout.lengthMeters
  const [dog, rival] = race.racers
  race.racers[0] = {
    ...dog!,
    meters: lap + 100,
    speed: 6,
    lateral: 0,
    traps: { ...dog!.traps, next: layout.traps.length, brakingSince: 0 },
  }
  race.racers[1] = {
    ...rival!,
    meters: 96.5,
    speed: 13,
    lateral: 0,
    traps: { ...rival!.traps, brakingSince: 0 },
  }
  const next = stepRace(race, 0.1, 0.7, 90)
  expect(next.racers[0]!.meters - lap - next.racers[1]!.meters).toBeGreaterThanOrEqual(3.39)
})

test('a rival can pull out from behind a stationary rider and pass in the other file', () => {
  let race = createRace(3000, 7, {}, 4, 6, 1000)
  for (let i = 0; i < 200; i++) race = stepRace(race, 0.1, 0, 0)
  expect(race.racers[0]!.meters).toBe(0)
  expect(race.racers.slice(1).every((x) => x.meters > 100)).toBe(true)
})

test('an upcoming narrowing leaves a wide starting grid two abreast', () => {
  const layout = {
    ...routeById('route-crit')!,
    loop: false,
    traps: [],
    widthSections: [{ fromMeters: 20, toMeters: 40, widthMeters: 4 }],
  }
  const race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7, false, {}, 10)
  expect(new Set(race.racers.map((x) => x.meters)).size).toBe(5)
  expect(race.racers.at(-1)!.meters).toBeCloseTo(-13.6)
})

test('a faster rider can pull out from a moving wheel below 2 m/s', () => {
  const pack = blockedPack(12)
  const race = {
    ...pack,
    t: 10,
    racers: pack.racers.map((x, i) => ({ ...x, meters: i === 0 ? 94.6 : x.meters, speed: 1.9 })),
  }
  const dog = stepRace(race, 0.1, 1).racers[0]!
  expect(Math.abs(dog.file!)).toBeGreaterThan(2)
  expect(dog.draft).toBe(0)
})

test('a center-file rider makes room for an outside rider waiting at a narrowing', () => {
  const layout = {
    ...routeById('route-crit')!,
    loop: false,
    traps: [],
    slopes: [0],
    widthSections: [{ fromMeters: 90, toMeters: 130, widthMeters: 4 }],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  race.racers = race.racers.map((x, i) => ({
    ...x,
    meters: [89.99, 88, 30, 25][i]!,
    lateral: [3.3, 0, 1.1, -1.1][i]!,
  }))
  for (let i = 0; i < 150; i++) {
    race = stepRace(race, 0.1, 1, 90)
    for (const rider of race.racers.filter((x) => x.meters >= 90 && x.meters < 130))
      expect(rider.lateral).toBe(0)
  }
  expect(race.racers[0]!.meters).toBeGreaterThan(130)
})

test('riders abreast ahead of a narrowing ease apart without stopping', () => {
  const layout = {
    ...routeById('route-crit')!,
    loop: false,
    traps: [],
    slopes: [0],
    widthSections: [{ fromMeters: 90, toMeters: 130, widthMeters: 4 }],
  }
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
  race.racers = race.racers.map((x, i) => ({
    ...x,
    meters: [66, 66, 20, 15][i]!,
    lateral: i % 2 === 0 ? 1.1 : -1.1,
    speed: 10,
  }))
  for (let i = 0; i < 80; i++) {
    race = stepRace(race, 0.1, 1, 90)
    for (const rider of race.racers.slice(0, 2)) {
      // Level with each other this close in, the one behind slows hard but keeps rolling.
      expect(rider.speed).toBeGreaterThan(1.5)
      if (rider.meters >= 90 && rider.meters < 130) expect(rider.lateral).toBe(0)
    }
  }
})

test('a rider with open air ahead moves over to a free wheel in the other file', () => {
  let race = createRace(3000, 7, {}, 4, 6)
  race = {
    ...race,
    t: 10,
    racers: race.racers.map((x, i) => ({
      ...x,
      meters: [94, 100, 60, 40][i]!,
      lateral: [-1.1, 1.1, 1.1, -1.1][i]!,
      speed: 14,
      move: { kind: 'pull' as const, from: 0, least: 100, until: 100, effort: 0.75 },
      nextThink: 100,
    })),
  }
  for (let i = 0; i < 20; i++) race = stepRace(race, 0.1, 0.6)
  expect(race.racers[0]!.lateral).toBe(1.1)
  expect(race.racers[0]!.draft).toBeGreaterThan(0.2)
})

// A file change the sim makes in one step snaps the bike sideways on screen, and a position clamp
// takes most of a rider's speed with it.
test.each([
  ['steady pedaling', 5, () => 1],
  ['bursts with coasting between', 3, (t: number) => (Math.floor(t / 7) % 3 ? 1.6 : 0)],
  ['long stops', 5, (t: number) => (Math.floor(t / 90) % 2 ? 0 : 0.9)],
])('a crowded Crit has no sudden speed losses, jumps or overlaps with %s', (_, seed, pedal) => {
  const layout = routeById('route-crit')!
  let race = createRouteRace(layout, 2, { ftp: 250, riderKg: 75 }, seed, false, {}, 10)
  while (!raceOver(race) && race.t < 600) {
    const before = race.racers
    const me = before[0]!
    const braking = me.traps.brakingSince !== null && !me.traps.slowed
    race = stepRace(race, 0.1, braking ? 0 : pedal(race.t))
    race.racers.forEach((x, i) => {
      const was = before[i]!
      if (x.finishedAt !== null) return
      expect(Math.abs(x.lateral! - was.lateral!)).toBeLessThanOrEqual(0.4)
      if (!x.traps.spill && !was.traps.spill) expect(was.speed - x.speed).toBeLessThanOrEqual(1)
      for (const other of race.racers.slice(i + 1)) {
        if (other.finishedAt !== null || x.traps.spill || other.traps.spill) continue
        if (x.aside || other.aside) continue
        const gap = x.meters - other.meters
        const road = gap - Math.round(gap / layout.lengthMeters) * layout.lengthMeters
        expect(Math.abs(road) >= 3.39 || Math.abs(x.lateral! - other.lateral!) >= 1.9).toBe(true)
      }
    })
  }
})

// Inside a Speed Trap zone, just past its exit with the pack still in single file, and on open road.
test.each([
  [100, 10, 0],
  [100, 10, 0.03],
  [205, 10, 0],
  [700, 4, 0],
  [700, 10, 0],
])(
  'at %i m with %i riders, nobody waits behind a Dog down to %d effort',
  (stopAt, size, effort) => {
    const layout = routeById('route-crit')!
    for (const seed of [0, 3, 7]) {
      let race = createRouteRace(layout, 3, { ftp: 250, riderKg: 75 }, seed, false, {}, size)
      while (race.racers[0]!.meters < stopAt) {
        const { brakingSince, slowed } = race.racers[0]!.traps
        race = stepRace(race, 0.1, brakingSince !== null && !slowed ? 0 : 1)
      }
      const waited = race.racers.map(() => 0)
      for (let i = 0; i < 4000; i++) {
        race = stepRace(race, 0.1, effort)
        race.racers.forEach((x, k) => {
          if (k > 0 && x.finishedAt === null && !x.traps.spill && x.speed < 0.5) waited[k]! += 0.1
        })
      }
      expect(Math.max(...waited)).toBeLessThan(3)
    }
  },
)

test('a single file of ten keeps rolling through a tight corner', () => {
  const layout = routeById('route-sizzle')!
  let race = createRouteRace(layout, 3, { ftp: 270, riderKg: 75 }, 31676, false, {}, 10)
  // The Dog is left far behind, so only the pack is on this stretch of road.
  race = { ...race, racers: race.racers.map((x, i) => (i ? x : { ...x, meters: -1e5 })) }
  let slowest = Infinity
  for (let i = 0; i < 1500; i++) {
    race = stepRace(race, 0.1, 0)
    if (race.t > 20) slowest = Math.min(slowest, ...race.racers.slice(1).map((x) => x.speed))
  }
  // The corner there is taken at 12 km/h.
  expect(slowest * 3.6).toBeGreaterThan(6)
})

test('a Dog that stopped rolls back into the pack when it pedals again', () => {
  const layout = routeById('route-crit')!
  let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7, false, {}, 10)
  while (race.racers[0]!.meters < 100) race = stepRace(race, 0.1, 1)
  for (let i = 0; i < 1500; i++) race = stepRace(race, 0.1, 0)
  const stoppedAt = race.racers[0]!.meters
  expect(Math.abs(race.racers[0]!.lateral!)).toBeGreaterThan(2)
  for (let i = 0; i < 20; i++) race = stepRace(race, 0.1, 1)
  expect(race.racers[0]!.meters).toBeGreaterThan(stoppedAt + 1)
  expect(race.racers[0]!.meters).toBeLessThan(210)
  expect(race.racers[0]!.lateral).toBe(0)
})

test.each([0.5, 3, 5, 8, 15])(
  'the grid gets away when the road narrows %d m past the line',
  (from) => {
    const layout = {
      ...routeById('route-crit')!,
      loop: false,
      traps: [],
      widthSections: [{ fromMeters: from, toMeters: 80, widthMeters: 4 }],
    }
    for (const size of [4, 10]) {
      let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7, false, {}, size)
      for (let i = 0; i < 400; i++) race = stepRace(race, 0.1, 1)
      expect(Math.min(...race.racers.map((x) => x.meters))).toBeGreaterThan(80)
    }
  },
)

test('a rider in the passing line takes an open place in its own file beside the other one', () => {
  const pack = blockedPack(12)
  let race: typeof pack = {
    ...pack,
    t: 10,
    // Its own file is clear. The rider level with it is in the far one, at the same pace.
    racers: pack.racers.map((x, i) => ({
      ...x,
      meters: [100, 102, 60, 40][i]!,
      lateral: [3.3, -1.1, 1.1, -1.1][i]!,
      wide: i === 0,
    })),
  }
  for (let i = 0; i < 15; i++) race = stepRace(race, 0.1, 0.8)
  expect(Math.abs(race.racers[0]!.lateral!)).toBe(1.1)
})

test.each([150, 100])(
  'a sprint can go around both files with %i m left on the last lap',
  (left) => {
    // Crit's first Speed Trap is 63 m into a lap that nobody will ride.
    const layout = routeById('route-crit')!
    let race = createRouteRace(layout, 1, { ftp: 250, riderKg: 75 }, 7)
    race = {
      ...race,
      t: 200,
      racers: race.racers.map((x, i) => ({
        ...x,
        meters: race.raceMeters - left + [0, 4, 4, -30][i]!,
        lateral: [1.1, 1.1, -1.1, -1.1][i]!,
        speed: 11,
        effort: 0.75,
        move: { kind: 'pull' as const, from: 200, least: 300, until: 300, effort: 0.75 },
        nextThink: 300,
        traps: { ...x.traps, next: layout.traps.length },
      })),
    }
    while (!raceOver(race)) race = stepRace(race, 0.1, 1.8)
    expect(standings(race)[0]!.id).toBe('dog')
  },
)

/** Riders mid-race at 13.7 m/s, each in the given place and move. The first is the Dog. */
function rolling(
  width: number,
  riders: { meters: number; lateral: number; kind: 'sit' | 'pull' | 'swap'; effort: number }[],
): ReturnType<typeof createRace> {
  const race = createRace(8000, 7, {}, 4, width)
  return {
    ...race,
    t: 20,
    racers: race.racers.map((x, i) => {
      const { meters, lateral, kind, effort } = riders[i]!
      const move = { kind, effort, from: 20, least: 60, until: 60 }
      return { ...x, meters, lateral, speed: 13.7, effort: 0.85, move, nextThink: 200 }
    }),
  }
}

test.each([12, 6])(
  'a rider pulls out from behind a wheel that is easing off, %s m road',
  (width) => {
    let race = rolling(width, [
      { meters: 1000, lateral: 1.1, kind: 'pull', effort: 0.9 },
      { meters: 1003.4, lateral: 1.1, kind: 'pull', effort: 0.6 },
      { meters: 940, lateral: 1.1, kind: 'pull', effort: 0.9 },
      { meters: 900, lateral: -1.1, kind: 'pull', effort: 0.9 },
    ])
    for (let i = 0; i < 30; i++) race = stepRace(race, 0.1, 0.75)
    for (let i = 0; i < 100; i++) race = stepRace(race, 0.1, 1.3)
    const [dog, leader] = race.racers
    expect(dog!.meters - leader!.meters).toBeGreaterThan(3.4)
  },
)

test.each([
  ['the passing line', 12, 1000],
  ['the empty second file', 6, 900],
])('a rival done pulling drops off into %s and lets its followers by', (_, width, otherFile) => {
  let race = rolling(width, [
    { meters: 850, lateral: 1.1, kind: 'pull', effort: 0.9 },
    { meters: 1003.4, lateral: 1.1, kind: 'swap', effort: 0.6 },
    { meters: 1000, lateral: 1.1, kind: 'sit', effort: 0.92 },
    { meters: otherFile, lateral: -1.1, kind: 'pull', effort: 0.9 },
  ])
  const behind = () => race.racers[2]!.meters - race.racers[1]!.meters
  for (let i = 0; i < 250 && behind() < 3.39; i++) race = stepRace(race, 0.1, 0.9)
  expect(behind()).toBeGreaterThanOrEqual(3.39)
})

test('a rival with nowhere to drop off keeps the pace up for the riders behind', () => {
  let race = rolling(6, [
    { meters: 850, lateral: 1.1, kind: 'pull', effort: 0.9 },
    { meters: 1003.4, lateral: 1.1, kind: 'swap', effort: 0.6 },
    { meters: 1000, lateral: 1.1, kind: 'sit', effort: 0.92 },
    { meters: 1003.4, lateral: -1.1, kind: 'pull', effort: 0.9 },
  ])
  for (let i = 0; i < 100; i++) race = stepRace(race, 0.1, 0.9)
  const [, swapper, , beside] = race.racers
  expect(Math.abs(swapper!.meters - beside!.meters)).toBeLessThan(3.4)
})

test('someone passing does not pull in behind a rival dropping back', () => {
  let race = rolling(12, [
    { meters: 1000, lateral: 1.1, kind: 'pull', effort: 0.9 },
    { meters: 1003.5, lateral: 3.3, kind: 'swap', effort: 0.6 },
    { meters: 1003.4, lateral: 1.1, kind: 'pull', effort: 0.85 },
    { meters: 1003.4, lateral: -1.1, kind: 'pull', effort: 0.85 },
  ])
  for (let i = 0; i < 60; i++) {
    race = stepRace(race, 0.1, 1.1)
    const [dog, swapper] = race.racers
    if (swapper!.meters > dog!.meters) expect(Math.abs(dog!.lateral!)).toBeLessThan(2)
  }
  expect(race.racers[0]!.speed).toBeGreaterThan(13)
})

test.each([
  ['empty', 900],
  ['taken', 1001.5],
])(
  'a rider behind a rival dropping back in the passing line is not held up, far file %s',
  (_, far) => {
    let race = rolling(12, [
      { meters: 1000, lateral: 3.3, kind: 'pull', effort: 0.9 },
      { meters: 1003.4, lateral: 3.3, kind: 'swap', effort: 0.6 },
      { meters: 1001.5, lateral: 1.1, kind: 'pull', effort: 0.9 },
      { meters: far, lateral: -1.1, kind: 'pull', effort: 0.7 },
    ])
    for (let i = 0; i < 200; i++) race = stepRace(race, 0.1, 1)
    // About what this effort is worth alone.
    expect(race.racers[0]!.speed).toBeGreaterThan(13.9)
  },
)

test('a rival part way through a pass does not take itself for the leader and ease off', () => {
  for (let seed = 0; seed < 20; seed++) {
    const race = rolling(12, [
      { meters: 997, lateral: 3.3, kind: 'pull', effort: 0.9 },
      { meters: 1000.5, lateral: 3.3, kind: 'pull', effort: 1 },
      { meters: 1003.4, lateral: 1.1, kind: 'pull', effort: 0.9 },
      { meters: 1003.4, lateral: -1.1, kind: 'pull', effort: 0.9 },
    ])
    const racers = race.racers.map((x, i) =>
      i === 1
        ? { ...x, wide: true, frontSince: -100, nextThink: 0, move: { ...x.move, least: 0 } }
        : x,
    )
    expect(stepRace({ ...race, seed, racers }, 0.1, 0.9).racers[1]!.move.kind).not.toBe('swap')
  }
})

test.each([
  [4, 3],
  [10, 3],
  [10, 5],
])(
  'with %i riders, a Dog starting %i s late is back in the pack by the Speed Trap',
  (size, late) => {
    const crit = routeById('route-crit')!
    const zone = crit.traps[0]!
    for (let seed = 0; seed < 10; seed++) {
      let race = createRouteRace(crit, 1, { ftp: 250, riderKg: 75 }, seed, false, {}, size)
      while (race.racers[0]!.meters < zone.exitMeters) {
        const { brakingSince, slowed } = race.racers[0]!.traps
        const pedaling = race.t >= late && (brakingSince === null || slowed)
        race = stepRace(race, 0.1, pedaling ? 1 : 0, pedaling ? 90 : 0)
        if (race.racers[0]!.meters > zone.brakeMeters) expect(race.racers[0]!.aside).toBe(false)
      }
    }
  },
)
