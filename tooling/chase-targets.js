// Rides the shared-chasing Targets table and checks each measure against it. See
// docs/superpowers/specs/2026-12-27-shared-chasing-design.md. Usage: npm run race:chase
const { fork } = require('node:child_process')
const os = require('node:os')
const path = require('node:path')
const loadSim = require('./load-sim')

const args = process.argv.slice(2)
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const root = path.resolve(option('--root') ?? path.join(__dirname, '..'))
const seeds = Number(option('--seeds') ?? 200)
const workers = Number(option('--workers') ?? Math.min(8, os.availableParallelism()))

const dt = 0.1
const width = 6
const sizes = [4, 10]
/** `target` is the share caught within 2 minutes, in percent, that the spec asks for. */
const cases = {
  'fresh, mixed, 60 m': { gap: 60, legs: 1, atLeast: 90 },
  'fresh, mixed, 100 m': { gap: 100, legs: 1, atLeast: 75 },
  'Legs 40%, mixed, 60 m': { gap: 60, legs: 0.4, atMost: 10 },
  'fresh, sitters, 60 m': { gap: 60, legs: 1, sitters: true, atMost: 20 },
}
const breakaways = { 4: 35, 10: 12 }
const distances = [10000, 25000]
/** A share of front time means little from a chase shorter than this (seconds). */
const leastChase = 20

/** A Race ridden to 900 m, then with the rider put `gap` meters up the road from the front NPC. */
function setUp(sim, size, seed, { gap, legs, sitters }, chase) {
  let race = sim.createRace(1e5, seed, {}, size, width)
  while (Math.max(...race.racers.map((x) => x.meters)) < 900) race = sim.stepRace(race, dt, 0.9)
  const npcs = race.racers.slice(1)
  const front = npcs.reduce((a, b) => (b.meters > a.meters ? b : a))
  const all = Object.values(sim.field).flat()
  const racers = race.racers.map((x, i) => {
    if (i === 0)
      return { ...x, meters: front.meters + gap, speed: front.speed, aside: false, attack: null }
    const next = { ...x, legs, tired: false, attack: null, letGoUntil: chase ? 0 : 1e9 }
    if (!sitters) return next
    // A sitter's profile, at the strength this NPC already had.
    const sitter = sim.field.sitter[(i - 1) % sim.field.sitter.length]
    const strength = x.profile.ftp / all.find((p) => p.id === x.profile.id).ftp
    return {
      ...next,
      style: 'sitter',
      profile: { ...sitter, id: x.id, ftp: sitter.ftp * strength },
    }
  })
  return { ...race, racers }
}

function ride(sim, size, seed, setup, chase) {
  let race = setUp(sim, size, seed, setup, chase)
  const front = {}
  const sitters = new Set(race.racers.filter((x) => x.style === 'sitter').map((x) => x.id))
  const offSince = new Map()
  let late = 0
  let caught = false
  for (let i = 0; i < 120 / dt && !caught; i++) {
    race = sim.stepRace(race, dt, 1.15)
    const [dog, ...npcs] = race.racers
    caught = dog.meters - Math.max(...npcs.map((x) => x.meters)) <= sim.drafting.reach
    const chasing = npcs.filter((x) => x.chase && x.chase.gone === null)
    for (const x of chasing) {
      if (!x.chase.gaveUp) offSince.delete(x.id)
      else if (!offSince.has(x.id)) offSince.set(x.id, race.t)
      if (
        race.t - (offSince.get(x.id) ?? Infinity) > 30 &&
        (x.move.kind === 'work' || x.move.kind === 'chase' || x.move.inChase)
      )
        late++
    }
    // The head of the leading group of chasers, while at least two in it are willing.
    const lead = chasing.reduce((a, b) => (!a || b.meters > a.meters ? b : a), null)
    if (!lead || lead.chase.gaveUp) continue
    const group = chasing.filter((x) => lead.meters - x.meters <= (size - 1) * sim.drafting.reach)
    if (group.filter((x) => x.chase.works).length >= 2) front[lead.id] = (front[lead.id] ?? 0) + dt
  }
  const total = Object.values(front).reduce((a, b) => a + b, 0)
  return {
    caught,
    late,
    busiest: total >= leastChase ? Math.max(...Object.values(front)) / total : null,
    front: total,
    sitterFront: Object.entries(front).reduce((a, [id, s]) => a + (sitters.has(id) ? s : 0), 0),
  }
}

/** Share of race time with a breakaway on the road, the rider steady at 90%. */
function away(sim, size, meters, seed) {
  let race = sim.createRace(meters, seed, {}, size, width)
  let on = 0
  let steps = 0
  while (race.racers[0].finishedAt === null) {
    race = sim.stepRace(race, dt, 0.9)
    steps++
    if (race.racers.some((x) => x.inBreakaway)) on++
  }
  return { on, steps }
}

function run(job) {
  const sim = loadSim(root)
  const results = []
  for (let seed = job.from; seed < job.to; seed++)
    results.push(
      job.meters
        ? away(sim, job.size, job.meters, seed)
        : ride(sim, job.size, seed, cases[job.name], job.chase),
    )
  return results
}

async function main() {
  const jobs = []
  const chunk = 25
  const add = (job, count) => {
    for (let from = 0; from < count; from += chunk)
      jobs.push({ ...job, from, to: Math.min(count, from + chunk) })
  }
  for (const size of sizes) {
    for (const name of Object.keys(cases))
      for (const chase of [true, false]) add({ name, size, chase }, seeds)
    // Long Races take a while each, and their shares vary less.
    for (const meters of distances) add({ meters, size }, Math.ceil(seeds / 5))
  }
  const results = new Map()
  const key = ({ name, meters, size, chase }) => [name ?? meters, size, chase].join()
  const worker = () =>
    new Promise((resolve, reject) => {
      const child = fork(__filename, args, { env: { ...process.env, CHASE_WORKER: '1' } })
      let job
      const next = () => {
        job = jobs.shift()
        if (job) child.send(job)
        else child.disconnect()
      }
      child.on('message', (result) => {
        results.set(key(job), [...(results.get(key(job)) ?? []), ...result])
        next()
      })
      child.on('exit', (code) => (code ? reject(new Error(`worker exited ${code}`)) : resolve()))
      next()
    })
  await Promise.all(Array.from({ length: workers }, worker))

  let missed = 0
  const report = (label, value, target, met) => {
    if (!met) missed++
    console.log(`${met ? 'ok  ' : 'MISS'} ${label}: ${value} (target ${target})`)
  }
  const sum = (all, of) => all.reduce((a, x) => a + of(x), 0)
  const percent = (part, whole) => (whole ? (100 * part) / whole : 0)
  for (const size of sizes) {
    const busiest = []
    let front = 0
    let sitterFront = 0
    let late = 0
    for (const [name, { atLeast, atMost, sitters, legs }] of Object.entries(cases)) {
      const share = (chase) => {
        const all = results.get(key({ name, size, chase }))
        return percent(
          sum(all, (x) => Number(x.caught)),
          all.length,
        )
      }
      const caught = share(true)
      const none = share(false)
      const met = atLeast ? caught >= atLeast : caught <= atMost && caught > none
      const target = atLeast ? `>= ${atLeast}%` : `<= ${atMost}%, above no chase`
      report(
        `n${size} caught, ${name}`,
        `${caught.toFixed(1)}% (no chase ${none.toFixed(1)}%)`,
        target,
        met,
      )
      const all = results.get(key({ name, size, chase: true }))
      late += sum(all, (x) => x.late)
      // Turns are shared in any fresh group; a mixed one is where sitters are judged.
      if (sitters || legs < 1) continue
      busiest.push(...all.flatMap((x) => (x.busiest === null ? [] : [x.busiest])))
      front += sum(all, (x) => x.front)
      sitterFront += sum(all, (x) => x.sitterFront)
    }
    busiest.sort((a, b) => a - b)
    const median = 100 * busiest[busiest.length >> 1]
    report(
      `n${size} busiest NPC's time at the front, median of ${busiest.length} chases`,
      `${median.toFixed(1)}%`,
      '<= 60%',
      median <= 60,
    )
    const sat = percent(sitterFront, front)
    report(`n${size} sitters' time at the front`, `${sat.toFixed(1)}%`, '< 10%', sat < 10)
    report(`n${size} chasing efforts 30 s after giving up`, late, '0', late === 0)
    for (const meters of distances) {
      const all = results.get(key({ meters, size }))
      const on = percent(
        sum(all, (x) => x.on),
        sum(all, (x) => x.steps),
      )
      report(
        `n${size} breakaway on the road, ${meters / 1000} km`,
        `${on.toFixed(1)}%`,
        `>= ${breakaways[size]}%`,
        on >= breakaways[size],
      )
    }
  }
  process.exitCode = missed ? 1 : 0
}

if (process.env.CHASE_WORKER) process.on('message', (job) => process.send(run(job)))
else main()
