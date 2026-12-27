// Rides seeded Races on every wide course and fails if a rider overlaps, jolts, stops or gets stuck.
// Plain Node, because a sim step takes about eight times as long inside Jest. See docs/race-sweep.md.
const { fork } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')

const args = process.argv.slice(2)
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const root = path.resolve(option('--root') ?? path.join(__dirname, '..'))
const seeds = Number(option('--seeds') ?? 3)
const workers = Number(option('--workers') ?? Math.min(6, os.availableParallelism()))

const dt = 0.1
const rider = { ftp: 250, riderKg: 75 }
/** Riders in one file closer than this overlap. A wheel is 3.4 m. */
const wheel = 3.39
/** What each check allows, in the unit it reports. */
const limits = {
  overlap: 0,
  sidestep: 0.4,
  'speed loss': 1.2,
  'rival stopped': 3,
  'roadside while riding': 25,
  'roadside through a Speed Trap': 5,
  'held behind a rider easing off': 20,
  'held beside open road': 35,
  'held up': 60,
}
const units = { overlap: 'steps', sidestep: 'm', 'speed loss': 'm/s' }
/** How many Races in a hundred may hold the Dog up this much longer than single file does. */
const heldSeconds = 30
const heldShare = 1

/** The Dog's effort at `t`, as a share of FTP. */
const pedaling = {
  steady: () => 1,
  'easy then hard': (t) => (t < 60 ? 0.6 : 1.25),
  'late start': (t) => (t < 3 ? 0 : 1),
  bursts: (t) => (Math.floor(t / 7) % 3 ? 1.6 : 0),
  stops: (t) => (t % 130 > 90 ? 0 : 1),
  creep: (t) => (t < 40 ? 1 : 0.03),
}

function load() {
  require.extensions['.ts'] = (mod, file) =>
    mod._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    )
  const from = (name) => require(path.join(root, 'src', name))
  return {
    ...from('racing/raceSim'),
    ...from('racing/routeRace'),
    ...from('racing/physics'),
    ...from('route/routeSim'),
    routes: from('race/routes').routes,
  }
}

function coursesIn(sim) {
  const crit = sim.routes.find((x) => x.id === 'route-crit')
  const narrows = [
    { fromMeters: 120, toMeters: 190, widthMeters: 4 },
    { fromMeters: 700, toMeters: 1100, widthMeters: 3.2 },
    { fromMeters: 1300, toMeters: 1400, widthMeters: 7 },
  ]
  return {
    'flat 12 m': { width: 12 },
    'flat 6 m': { width: 6 },
    narrows: { layout: { ...crit, traps: [], widthSections: narrows }, width: 12 },
    ...Object.fromEntries(
      sim.routes
        .filter((x) => x.widthMeters >= 6)
        .map((x) => [x.name, { layout: x, width: x.widthMeters }]),
    ),
  }
}

/** Rides one Race and returns the worst of each check, with where it happened. */
function ride(sim, { layout, width }, size, pedal, seed) {
  const lap = layout ? (layout.loop ? layout.lengthMeters : undefined) : 1000
  let race = layout
    ? sim.createRouteRace(layout, 1, rider, seed, false, {}, size, false, width)
    : sim.createRace(3000, seed, {}, size, width, lap)
  const worst = Object.fromEntries(Object.keys(limits).map((x) => [x, { value: 0 }]))
  const spells = new Map()
  const note = (check, value, who) => {
    if (value > worst[check].value)
      worst[check] = {
        value,
        at: `${who.id} at ${who.meters.toFixed(0)} m, ${race.t.toFixed(0)} s`,
      }
  }
  /** Tracks how long something has been true without a break. */
  const spell = (check, who, on) => {
    const key = check + who.id
    const seconds = on ? (spells.get(key) ?? 0) + dt : 0
    spells.set(key, seconds)
    note(check, seconds, who)
  }
  const apart = (a, b) => {
    const gap = b.meters - a.meters
    return lap ? gap - Math.round(gap / lap) * lap : gap
  }
  const inTrap = (meters, before, after) =>
    (layout?.traps ?? []).some((x) => {
      const here = lap ? meters - Math.floor(meters / lap) * lap : meters
      return here > x.brakeMeters - before && here < x.exitMeters + after
    })
  const riding = (x) => x.finishedAt === null && !x.traps.spill
  const twoWide = race.widthMeters !== undefined

  while (race.t < 700 && race.racers.some((x) => x.finishedAt === null)) {
    const before = race.racers
    const { brakingSince, slowed } = before[0].traps
    const effort = brakingSince !== null && !slowed ? 0 : pedal(race.t)
    race = sim.stepRace(race, dt, effort, effort > 0 ? 90 : 0)
    const [dog] = race.racers
    race.racers.forEach((x, i) => {
      const was = before[i]
      if (!riding(x) || !riding(was)) return
      note('speed loss', was.speed - x.speed, x)
      if (i > 0) spell('rival stopped', x, race.t > 5 && x.speed < 0.5)
      if (!twoWide) return
      note('sidestep', Math.abs(x.lateral - was.lateral), x)
      const behindEasing = race.racers.some(
        (o) =>
          o.move.kind === 'swap' &&
          riding(o) &&
          o.traps.brakingSince === null &&
          o.effort < 0.7 * (o.profile?.ftp ?? 1) &&
          apart(x, o) > 3 &&
          apart(x, o) < 6 &&
          Math.abs(o.lateral - x.lateral) < 1,
      )
      spell('held behind a rider easing off', x, behindEasing)
      for (const o of race.racers.slice(i + 1))
        if (
          riding(o) &&
          !x.aside &&
          !o.aside &&
          Math.abs(apart(x, o)) < wheel &&
          Math.abs(x.lateral - o.lateral) < 1.9
        )
          note('overlap', worst.overlap.value + 1, x)
    })
    if (!riding(dog)) continue
    const pulledOver = !!dog.aside && dog.speed > 2
    spell('roadside while riding', dog, pulledOver)
    if (pulledOver && inTrap(dog.meters, 0, 0))
      note('roadside through a Speed Trap', worst['roadside through a Speed Trap'].value + dt, dog)

    const alone = layout
      ? sim.steadySpeed(race.road, effort, sim.routeSlope(layout, dog.meters), 1)
      : sim.speedAt(effort)
    // Speeding up again is not being held up, and nor is a Speed Trap.
    const held =
      effort > 0.3 &&
      race.t > 15 &&
      dog.speed < alone * 0.93 &&
      dog.speed <= before[0].speed + 0.02 &&
      !inTrap(dog.meters, 150, 60)
    spell('held up', dog, held)
    if (!twoWide) continue
    const near = race.racers.filter((x) => x !== dog && riding(x) && Math.abs(apart(dog, x)) < 14)
    const inFile = (file) => near.some((x) => Math.abs(x.lateral - file) < 1.9)
    const blocked = near.some(
      (x) => apart(dog, x) > 0 && apart(dog, x) < 4.5 && Math.abs(x.lateral - dog.lateral) < 1,
    )
    const open = [1.1, -1.1].some((file) => Math.abs(file - dog.lateral) > 1.9 && !inFile(file))
    spell('held beside open road', dog, held && blocked && open)
  }
  return worst
}

function sweep({ course, size }) {
  const sim = load()
  const setup = coursesIn(sim)[course]
  const failures = []
  let races = 0
  let heldLonger = 0
  let longest = 0
  for (const [name, pedal] of Object.entries(pedaling))
    for (let seed = 0; seed < seeds; seed++) {
      const worst = ride(sim, setup, size, pedal, seed)
      const single = ride(sim, { ...setup, width: 0 }, size, pedal, seed)
      // Climbs and slow rivals hold the Dog up in single file too. Only the difference counts.
      worst['held up'].value -= single['held up'].value
      races++
      heldLonger += worst['held up'].value > heldSeconds
      longest = Math.max(longest, worst['held up'].value)
      for (const [check, { value, at }] of Object.entries(worst))
        if (value > limits[check] + 1e-9)
          failures.push(
            `${course}, ${size} riders, ${name}, seed ${seed}: ${check} ${value.toFixed(1)} ${units[check] ?? 's'} (limit ${limits[check]}), ${at}`,
          )
    }
  return { failures, races, heldLonger, longest }
}

async function main() {
  const jobs = Object.keys(coursesIn(load())).flatMap((course) =>
    [10, 4].map((size) => ({ course, size })),
  )
  const total = { failures: [], races: 0, heldLonger: 0, longest: 0 }
  const worker = () =>
    new Promise((resolve, reject) => {
      const child = fork(__filename, args, { env: { ...process.env, RACE_SWEEP_WORKER: '1' } })
      const next = () => (jobs.length ? child.send(jobs.shift()) : child.disconnect())
      child.on('message', (result) => {
        total.failures.push(...result.failures)
        total.races += result.races
        total.heldLonger += result.heldLonger
        total.longest = Math.max(total.longest, result.longest)
        next()
      })
      child.on('exit', (code) => (code ? reject(new Error(`worker exited ${code}`)) : resolve()))
      next()
    })
  await Promise.all(Array.from({ length: workers }, worker))

  const share = (100 * total.heldLonger) / total.races
  if (share > heldShare)
    total.failures.push(
      `The Dog was held up over ${heldSeconds} s longer than single file in ${share.toFixed(1)}% of Races (limit ${heldShare}%)`,
    )
  console.log(total.failures.sort().join('\n'))
  console.log(
    `${total.races} Races, ${total.failures.length} failures. Held up over ${heldSeconds} s longer than single file: ${total.heldLonger}, longest ${total.longest.toFixed(0)} s.`,
  )
  process.exitCode = total.failures.length ? 1 : 0
}

if (process.env.RACE_SWEEP_WORKER) process.on('message', (job) => process.send(sweep(job)))
else main()
