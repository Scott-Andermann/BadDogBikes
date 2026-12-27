import FitParser from 'fit-file-parser'
import { buildRide } from '../app/ridePlan'
import { newProfile } from '../app/profile'
import { evenChallenges } from '../core/even-plan.testutil'
import { buildRideFit } from '../core/ride-fit'
import { createSimulatedClock } from '../core/simulated-clock'
import type { TrainerControl, TrainerLink, TrainerTelemetry } from '../core/trainer-link'
import { createSimulatedTrainer, type SimulatedTrainerProfile } from '../core/trainer-simulator'
import { createRideSession } from './rideSession'
import type { UpgradeId } from './upgrades'

const { rig } = newProfile()
const startedAtMs = Date.UTC(2026, 11, 19, 8)

async function start({
  rider = 'perfect',
  demo = true,
  trainer: given,
  rig: worn = rig,
  even = true,
  asleepMs = () => 0,
}: {
  rider?: SimulatedTrainerProfile
  demo?: boolean
  trainer?: TrainerLink
  rig?: typeof rig
  /** False keeps the Workout Shape, so each Challenge has its own target. */
  even?: boolean
  /** How long the phone has been suspended: real time that the Ride's clock never saw. */
  asleepMs?: () => number
} = {}) {
  const clock = createSimulatedClock()
  const trainer = given ?? createSimulatedTrainer(clock, rider)
  const [device] = await trainer.scan()
  await trainer.connect(device!.id)
  const controls: TrainerControl[] = []
  const send = trainer.setControl
  trainer.setControl = (c) => {
    controls.push(c)
    send(c)
  }
  const built = buildRide({ type: 'Threshold', minutes: 30, depth: 1, ftp: 200, seed: 0, demo })
  const session = createRideSession({
    ride: even ? { ...built, plan: evenChallenges(built.plan, 190) } : built,
    rig: worn,
    ftp: 200,
    trainer,
    clock,
    random: () => 0.99,
    now: () => startedAtMs + clock.nowMs() + asleepMs(),
  })
  return {
    session,
    controls,
    trainer,
    ride: (seconds: number) => {
      clock.advanceBy(Math.round(seconds * 1000))
      return session.view()
    },
  }
}
type Ride = Awaited<ReturnType<typeof start>>

/** Rides on, a tenth of a second at a time, until `done`. */
function rideUntil({ ride }: Ride, done: (view: ReturnType<Ride['ride']>) => boolean) {
  for (let i = 0; i < 3000; i++) {
    const view = ride(0.1)
    if (done(view)) return view
  }
  throw new Error('Never happened')
}

/** Picks Autopilot at the first Recovery that offers it; `random` decides the cards. */
async function startWithAutopilot(trainer?: TrainerLink) {
  const s = await start({ trainer })
  rideUntil(s, (v) => v.recovery !== null)
  const cards = s.session.view().recovery!.offer
  const held: UpgradeId[] = ['autopilot']
  expect(cards.length).toBe(3)
  s.session.view().ledger.upgrades.push(...held)
  return s
}

it("rides a demo to the end: both Passes, the second against the Boss, and the full Ride's minutes", async () => {
  const { ride } = await start()
  expect(ride(141).result).toBeNull()
  const { result, status } = ride(1)
  expect(status).toBe('completed')
  expect(result).toMatchObject({
    type: 'Threshold',
    minutesRidden: 30,
    forfeited: false,
    recording: { startedAtMs },
  })
  expect(result!.records).toMatchObject([
    { passed: true, isBoss: false, streak: 1 },
    { passed: true, isBoss: true, streak: 2 },
  ])
})

it('a rider who fades loses both Challenges of a full Ride', async () => {
  const { ride } = await start({ rider: 'fading', demo: false })
  const { result } = ride(30 * 60)
  expect(result!.minutesRidden).toBe(30)
  expect(result!.records).toMatchObject([
    { passed: false, streak: 0 },
    { passed: false, streak: 0 },
  ])
})

it('dates a moment of its clock as it dates the recording, after the phone has slept too', async () => {
  let asleep = 0
  const s = await start({ asleepMs: () => asleep })
  const clockMsAt = (seconds: number) => startedAtMs + seconds * 1000
  s.ride(10)
  expect(s.session.realTimeMs(10_000)).toBe(clockMsAt(10))
  s.session.pause()
  asleep = 90_000
  s.session.resume()
  s.ride(10)
  const last = s.session.realTimeMs(20_000)
  expect(last).toBe(clockMsAt(110))
  s.session.forfeit()
  expect(s.session.view().result!.recording!.samples.at(-1)!.timestampMs).toBe(last)
})

describe('a pause freezes what the rider was doing', () => {
  it('a Shortcut keeps its time left, and nobody gains ground', async () => {
    const s = await start()
    rideUntil(s, (v) => v.race !== null && v.race.shortcuts.length > 0)
    s.session.takeShortcut()
    const before = s.ride(5)
    expect(before.race!.active).not.toBeNull()
    s.session.pause()
    const paused = s.ride(60)
    expect(paused.status).toBe('paused')
    expect(paused.race).toEqual(before.race)
    expect(paused.phase).toEqual(before.phase)
    s.session.resume()
    const after = s.ride(1)
    expect(after.race!.t).toBeCloseTo(before.race!.t + 1)
    expect(after.race!.active).toEqual(before.race!.active)
  })

  it('Autopilot keeps its time left', async () => {
    const s = await startWithAutopilot()
    rideUntil(s, (v) => v.race !== null && v.race.t > 5)
    s.session.startAutopilot()
    const before = s.ride(4)
    s.session.pause()
    s.ride(60)
    s.session.resume()
    expect(s.ride(5).race!.autopilot).toEqual(before.race!.autopilot)
    expect(s.ride(1.1).race!.autopilot).toBeNull()
  })

  it('Shortcuts and Autopilot cannot be started while paused', async () => {
    const s = await startWithAutopilot()
    rideUntil(s, (v) => v.race !== null && v.race.shortcuts.length > 0)
    s.session.pause()
    s.session.takeShortcut()
    s.session.startAutopilot()
    expect(s.session.view().race).toMatchObject({ active: null, autopilot: null })
  })
})

it('pauses when the trainer drops out, and waits for the rider after it comes back', async () => {
  const { session, ride } = await start({ rider: 'disconnect-reconnect' })
  const lost = ride(10.5)
  expect(lost).toMatchObject({ status: 'paused', connected: false })
  session.resume()
  const back = ride(5)
  expect(back).toMatchObject({ status: 'paused', connected: true })
  expect(back.race!.t).toBe(lost.race!.t)
  session.resume()
  expect(ride(1).race!.t).toBeCloseTo(lost.race!.t + 1)
})

it('Autopilot eases the trainer to half the Plan, then gives the road back, without costing the Pass', async () => {
  const s = await startWithAutopilot()
  rideUntil(s, (v) => v.race !== null && v.race.t > 5)
  s.controls.length = 0
  s.session.startAutopilot()
  // The first card, Heavy Collar, raised the 190 W Plan by 3%.
  expect(s.controls).toEqual([{ kind: 'erg', watts: 98 }])
  expect(s.ride(8).telemetry!.powerWatts).toBe(98)
  s.ride(3)
  expect(s.controls[1]).toMatchObject({ kind: 'slope' })
  const { result } = s.ride(60)
  expect(result!.records[1]).toMatchObject({ passed: true })
})

it('time on Autopilot is not judged, so Compliance stays perfect', async () => {
  const s = await startWithAutopilot()
  rideUntil(s, (v) => v.race !== null && v.race.t > 5)
  s.session.startAutopilot()
  expect(s.ride(20).compliance).toEqual({ outcome: 'pass', compliance: 1 })
})

it("tilts the trainer on a Shortcut's hills", async () => {
  const s = await start()
  rideUntil(s, (v) => v.race !== null && v.race.shortcuts.length > 0)
  s.session.takeShortcut()
  s.ride(25)
  const slopes = s.controls.flatMap((c) => (c.kind === 'slope' ? [c.slope] : []))
  expect(Math.max(...slopes)).toBeGreaterThan(0.02)
  expect(Math.min(...slopes)).toBeLessThan(-0.02)
})

describe('a trainer that is connected but silent', () => {
  const silent = () => {
    const listeners = new Set<(s: TrainerTelemetry) => void>()
    const trainer: TrainerLink = {
      scan: async () => [{ id: 'x', name: 'x' }],
      connect: async () => {},
      disconnect: async () => {},
      getConnectionState: () => 'connected',
      subscribeConnectionState: () => () => {},
      subscribeTelemetry: (l) => {
        listeners.add(l)
        return () => listeners.delete(l)
      },
      setControl: () => {},
    }
    return { trainer, send: (s: TrainerTelemetry) => listeners.forEach((listen) => listen(s)) }
  }

  it('keeps trainer distance and active time on a forfeit with no power samples', async () => {
    const { trainer } = silent()
    const distance = new Set<(meters: number) => void>()
    trainer.subscribeDistance = (listener) => {
      distance.add(listener)
      return () => {
        distance.delete(listener)
      }
    }
    const send = (meters: number) => distance.forEach((listener) => listener(meters))
    const { session, ride } = await start({ trainer, demo: false })
    send(1000)
    ride(1.5)
    send(1007)
    session.pause()
    ride(10)
    send(1100)
    session.resume()
    send(1200)
    ride(2.25)
    send(1205)
    session.forfeit()
    expect(session.view().result).toMatchObject({
      forfeited: true,
      trainerActiveSeconds: 3.75,
      trainerDistanceMeters: 12,
      recording: { distanceMeters: expect.any(Number), samples: [] },
    })
    expect(session.view().result!.recording!.distanceMeters).toBeCloseTo(
      session.view().result!.virtualDistanceMeters!,
    )
    expect(distance.size).toBe(0)
  })

  it('keeps the projected finish in place at steady watts and moves it when power changes', async () => {
    const { trainer, send } = silent()
    const s = await start({ trainer })
    s.ride(3.9)
    send({ timestampMs: 3900, powerWatts: 190, cadenceRpm: 85 })
    const first = s.ride(0.1)
    expect(first.finish!.meters).toBeGreaterThan(first.track.dogMeters + 800)

    const steady = s.ride(1)
    expect(steady.track.dogMeters).toBeGreaterThan(first.track.dogMeters)
    expect(steady.finish).toEqual(first.finish)
    send({ timestampMs: 5000, powerWatts: 210, cadenceRpm: 85 })
    const faster = s.ride(1)
    expect(faster.finish!.meters).toBeGreaterThan(steady.finish!.meters + 50)
    send({ timestampMs: 6000, powerWatts: 95, cadenceRpm: 100 })
    const slower = s.ride(1)
    expect(slower.finish!.meters).toBeLessThan(faster.finish!.meters - 400)

    for (let at = 7; at < 64; at++) {
      send({ timestampMs: at * 1000, powerWatts: 95, cadenceRpm: 90 })
      s.ride(1)
    }
    const completed = s.session.view()
    expect(completed.track.dogMeters).toBeCloseTo(slower.finish!.meters, 4)
    expect(completed.finish).toBeNull()
  })

  it('stops the Dog after 3 s without data', async () => {
    const { trainer, send } = silent()
    const { ride } = await start({ trainer })
    ride(5)
    send({ timestampMs: 5000, powerWatts: 190, cadenceRpm: 90 })
    expect(ride(2.5).race!.groundSpeed).toBeCloseTo(1)
    const silentView = ride(1)
    expect(silentView.race!.groundSpeed).toBe(0)
    expect(silentView).toMatchObject({ telemetry: null, trainerSilent: true })
  })

  it('a Challenge that is mostly silent is not a Pass, and keeps the Streak', async () => {
    const { trainer, send } = silent()
    const s = await start({ trainer })
    const pedalTo = (end: number) => {
      for (let at = end - 60; at < end; at++) {
        s.ride(1)
        send({ timestampMs: at * 1000 + 500, powerWatts: 200, cadenceRpm: 90 })
      }
    }
    s.ride(4)
    pedalTo(64) // all of Challenge 1
    expect(s.ride(1).ledger).toMatchObject({ streak: 1, records: [{ passed: true }] })
    s.ride(20)
    send({ timestampMs: 84_500, powerWatts: 200, cadenceRpm: 90 }) // past the settling time, then nothing
    const { ledger, lastUnscored } = s.ride(60)
    expect(lastUnscored).toBe(true)
    expect(ledger.streak).toBe(1)
    expect(ledger.records).toHaveLength(1)
  })

  it('leaves a Challenge with no data unscored, with no record', async () => {
    const { ride } = await start({ trainer: silent().trainer })
    const view = ride(65)
    expect(view.lastUnscored).toBe(true)
    expect(view.ledger.records).toEqual([])
    expect(ride(77).result!.records).toEqual([])
  })
})

it("records the Plan's watts with every sample, and where each Challenge starts and ends", async () => {
  const s = await start({ even: false })
  rideUntil(s, (v) => v.race !== null && v.race.shortcuts.length > 0)
  s.session.takeShortcut()
  const { recording } = s.ride(150).result!
  const planned = buildRide({
    type: 'Threshold',
    minutes: 30,
    depth: 1,
    ftp: 200,
    seed: 0,
    demo: true,
  }).plan.phases.filter((phase) => phase.kind === 'challenge')
  expect(planned[0]!.targetWatts).not.toBe(planned[1]!.targetWatts)
  const moments = recording!.moments!
  expect(moments.map((m) => m.kind)).toEqual([
    'challenge',
    'shortcut',
    'recovery',
    'challenge',
    'recovery',
  ])
  const starts = moments.filter((m) => m.kind === 'challenge')
  const ends = moments.filter((m) => m.kind === 'recovery')
  planned.forEach((phase, i) => {
    // A sample covers the second before it, so one on the boundary belongs to what just ended.
    const during = recording!.samples.filter(
      (x) => x.timestampMs > starts[i]!.atMs && x.timestampMs <= ends[i]!.atMs,
    )
    expect(during.length).toBeGreaterThanOrEqual(phase.durationMs / 1000 - 1)
    expect(new Set(during.map((x) => x.targetWatts))).toEqual(new Set([phase.targetWatts]))
  })
})

describe('choosing an Upgrade in Recovery', () => {
  it('in a full Ride closes 30 s before the Challenge, taking the first card if none was chosen', async () => {
    const s = await start({ demo: false })
    const open = s.ride((6 + 8.5) * 60 + 1)
    const [first] = open.recovery!.offer
    expect(open.recovery!.closesInMs).toBe(149_000)
    expect(s.ride(148).recovery).not.toBeNull()
    const closed = s.ride(1.5)
    expect(closed.recovery).toBeNull()
    expect(closed.ledger.upgrades).toEqual([first])
    expect(closed.phase!.kind).toBe('recovery')
    const next = s.ride(30)
    expect(next.phase!.kind).toBe('challenge')
    expect(next.ledger.upgrades).toEqual([first])
  })

  it('keeps the confirmed card, and confirming does not cut Recovery short', async () => {
    const s = await start()
    const { offer } = rideUntil(s, (v) => v.recovery !== null).recovery!
    s.session.chooseUpgrade(1)
    s.session.confirmUpgrade()
    expect(s.session.view().recovery!.choice).toBe(offer[1])
    expect(s.ride(10).phase!.kind).toBe('recovery')
    expect(s.ride(6).ledger.upgrades).toEqual([offer[1]])
  })
})

it('a Forfeit keeps finished Challenges and the samples ridden, and only happens once', async () => {
  const { session, ride } = await start()
  ride(90)
  session.forfeit()
  const { result, status } = session.view()
  expect(status).toBe('forfeit')
  expect(result!.forfeited).toBe(true)
  expect(result!.records).toHaveLength(1)
  expect(result!.recording!.samples.length).toBeGreaterThanOrEqual(89)
  expect(result!.recording!.samples.length).toBeLessThanOrEqual(90)
  session.forfeit()
  ride(10)
  expect(session.view().result).toBe(result)
})

it('a Forfeited Ride exports to a FIT file in real time, with the pause left out, even if the phone slept', async () => {
  let asleep = 0
  const s = await start({ asleepMs: () => asleep })
  s.ride(10)
  s.session.pause()
  s.ride(60)
  asleep = 540_000
  s.session.resume()
  s.ride(10)
  s.session.forfeit()
  const { startedAtMs: from, samples, pauses } = s.session.view().result!.recording!

  const { bytes } = buildRideFit(from, samples, pauses)
  const fit = await new FitParser({ force: false, strict: true, mode: 'list' }).parseAsync(
    Uint8Array.from(bytes).buffer,
  )
  const records = fit.records ?? []
  expect(records.map((r) => r.power)).toEqual(
    samples.map((sample) => Math.round(sample.powerWatts)),
  )
  const seconds = records.map((r) => (new Date(r.timestamp!).getTime() - startedAtMs) / 1000)
  expect(seconds[0]).toBe(0)
  expect(seconds.filter((at) => at > 11 && at < 608)).toEqual([])
  expect(seconds.at(-1)).toBeGreaterThan(615)
  expect(fit.sessions![0]!.total_timer_time).toBeGreaterThan(18)
  expect(fit.sessions![0]!.total_timer_time).toBeLessThan(21)
})
