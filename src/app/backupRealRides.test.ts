// Rides made by the app's own sessions, sims and entry builders, ended at every awkward moment. A backup must take each one:
// a Ride the check refuses is left out of the file, and restoring then deletes it.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createRideRecorder } from '../core/ride-recorder'
import type { RideRecording } from '../core/ride-fit'
import { createSimulatedClock, type SimulatedClock } from '../core/simulated-clock'
import type { SimulatedLink, TrainerTelemetry } from '../core/trainer-link'
import { createSimulatedTrainer } from '../core/trainer-simulator'
import { createPadTrainer } from '../game/padTrainer'
import { createRampSession, demoPace } from '../game/rampSession'
import { createRideSession } from '../game/rideSession'
import { maxLaps, routeById, routes, type RouteLayout } from '../race/routes'
import { advanceTrack, startTrack } from '../race/trackProgress'
import type { RaceTrackId } from '../race/protocol'
import { freshRider, rideDemo } from '../racing/demoRider'
import { createLapTimer } from '../racing/lapTimer'
import {
  createRace,
  createRouteRace,
  dogOf,
  raceOver,
  raceTuning,
  settleRace,
  stepRace,
  type RaceState,
} from '../racing/raceSim'
import { startOf, stepStart, warmupFor, type RaceStart } from '../racing/raceStart'
import { createTrainerRider } from '../racing/trainerRider'
import { startRoute } from '../route/routeSim'
import { createRouteTrainer } from '../route/routeTrainer'
import { routeElevation } from '../route/slope'
import { loadChart } from './rideChart'
import { createBackup, restoreBackup, checkBackup } from './backup'
import {
  applyRace,
  applyRampTest,
  applyRide,
  applyRouteRide,
  newProfile,
  type Profile,
} from './profile'
import { raceCourse } from './raceCourse'
import {
  raceEntry,
  rampEntry,
  routeEntry,
  saveRide,
  trainingEntry,
  loadRides,
  type RideEntry,
  type RideFiles,
} from './rideHistory'
import { addLapTimes, raceResult, rampRide, routeRideEnd } from './rideResults'
import { demo, buildRide, type RideType } from './ridePlan'
import { demoStep, demoTick } from './routeDemo'
import { loadProfile, saveProfile } from './storage'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const day = '2026-12-22'
const finishedAtMs = Date.UTC(2026, 11, 22, 12)
const ftp = 250
const rider: Profile = {
  ...newProfile(),
  ftp,
  ftpSource: 'entered',
  brakePrompts: true,
  brakeOnEase: true,
}

type Made = { profile: Profile; entry: RideEntry; recording?: RideRecording }

/** How the rider rides: the on-screen pads (no trainer), or a trainer, with or without a heart rate strap. */
type Gear = 'pads' | 'trainer' | 'trainer and strap' | 'trainer reporting nonsense'

async function connect(
  clock: SimulatedClock,
  gear: Gear,
  watts: (target: number) => number = (target) => target,
) {
  const base = createSimulatedTrainer(clock, 'perfect')
  let meters = 1000
  const heard = new Set<(total: number) => void>()
  const link: SimulatedLink & { subscribeDistance(listener: (total: number) => void): () => void } =
    {
      ...base,
      subscribeTelemetry: (listener) =>
        base.subscribeTelemetry((sample: TrainerTelemetry) => {
          listener({
            ...sample,
            // What the Bluetooth link allows: a signed 16-bit number of watts, never below 0.
            powerWatts: gear === 'trainer reporting nonsense' ? 32_767 : watts(sample.powerWatts),
            ...(gear === 'trainer and strap' && { heartRateBpm: 151 }),
          })
          meters += 7
          heard.forEach((tell) => tell(meters))
        }),
      subscribeDistance(listener) {
        heard.add(listener)
        return () => heard.delete(listener)
      },
    }
  const [device] = await link.scan()
  await link.connect(device!.id)
  link.cue({ targetWatts: ftp, planWatts: ftp })
  return link
}

type RaceStop =
  | 'as the warm-up starts'
  | 'in the warm-up'
  | 'in the countdown'
  | 'just after GO'
  | 'part way'
  | 'at the line'

/** The Race screen's clock, driving the same sim, start sequence and lap timer. */
async function race(
  track: RaceTrackId,
  laps: number,
  stop: RaceStop,
  gear: Gear,
  riders: number = raceTuning.fieldSize,
): Promise<Made> {
  const course = raceCourse(track)
  const onTrainer = gear !== 'pads'
  const clock = createSimulatedClock()
  let state: RaceState = course.route
    ? createRouteRace(course.route, laps, rider, 7, onTrainer, {}, riders)
    : createRace(course.lapMeters * laps, 7, {}, riders)
  let start: RaceStart = startOf(
    stop === 'as the warm-up starts' || stop === 'in the warm-up'
      ? 180
      : stop === 'at the line'
        ? 60
        : 0,
  )
  let warmup = warmupFor(state)
  let settled: RaceState | null = null
  let pedaller = freshRider()
  let virtualDistanceMeters = 0
  const lapTimer = createLapTimer(course.lapMeters, laps)
  const link = onTrainer ? await connect(clock, gear) : null
  const legs = link && createTrainerRider(link, ftp, clock.nowMs)
  const recorder = link ? createRideRecorder(() => finishedAtMs - 3_600_000 + clock.nowMs()) : null
  recorder?.setDistance(0)
  link?.subscribeTelemetry((sample) => recorder?.hear(sample))
  link?.subscribeDistance((meters) => recorder?.hearDistance(meters))

  const reached = () =>
    stop === 'as the warm-up starts'
      ? true
      : stop === 'in the warm-up'
        ? start.phase === 'warmup' && start.warmedSeconds > 20
        : stop === 'in the countdown'
          ? start.phase === 'countdown'
          : stop === 'just after GO'
            ? state.t > 0
            : stop === 'part way'
              ? state.t > 90
              : raceOver(state)

  for (let tick = 0; !reached(); tick++) {
    if (tick > 200_000) throw new Error(`Never reached: ${stop}`)
    clock.advanceBy(100)
    const { phase } = start
    const riding = phase === 'warmup' || phase === 'fade' ? warmup : state
    if (legs) legs.steer(false)
    else {
      // A broken bike is only mended with the pedals still.
      const going = !dogOf(riding).traps.spill
      pedaller = rideDemo(pedaller, { pedal: going, push: going }, 1, 0.1, 0)
    }
    const effort = legs ? legs.effort() : pedaller.effort
    if (phase !== 'race') {
      if (phase === 'warmup' && !raceOver(riding)) {
        warmup = stepRace(riding, 0.1, effort)
        virtualDistanceMeters += Math.max(0, dogOf(warmup).meters - dogOf(riding).meters)
        recorder?.setDistance(virtualDistanceMeters)
      }
      start = stepStart(start, 0.1)
      continue
    }
    state = stepRace(riding, 0.1, effort, legs?.cadence())
    virtualDistanceMeters += Math.max(0, dogOf(state).meters - dogOf(riding).meters)
    recorder?.setDistance(virtualDistanceMeters)
    lapTimer.record(riding, state)
    if (raceOver(state) && state.road) settled = settleRace(state)
  }
  recorder?.stop()
  const result = raceResult({
    race: settled ?? state,
    track,
    laps,
    lapMeters: course.lapMeters,
    lapTimes: lapTimer.times,
    warmupSeconds: start.warmedSeconds,
    onTrainer,
    recorder,
    virtualDistanceMeters,
  })
  const { profile, report } = applyRace(rider, result, day)
  return {
    profile,
    entry: raceEntry(result, report, finishedAtMs, rider),
    recording: result.recording,
  }
}

type RouteStop = 'at once' | 'after one tick' | 'part way' | 'at the line'
/** How the pads are held: easing off for each corner, or flat out into it and a Spill. */
type Pedals = 'pedalling' | 'flat out'

async function routeRide(
  layout: RouteLayout,
  laps: number,
  stop: RouteStop,
  gear: Gear,
  pedals: Pedals = 'pedalling',
): Promise<Made> {
  const clock = createSimulatedClock()
  let state = startRoute(layout, rider, laps, { seed: 7 })
  const lapTimes: number[] = []
  const link = gear === 'pads' ? null : await connect(clock, gear)
  const recorder = link ? createRideRecorder(() => finishedAtMs - 3_600_000 + clock.nowMs()) : null
  recorder?.setDistance(0)
  link?.subscribeTelemetry((sample) => recorder?.hear(sample))
  let trainerMeters: number | undefined
  link?.subscribeDistance((meters) => {
    trainerMeters = meters - 1000
  })
  const routeTrainer = link && createRouteTrainer(link, ftp, clock.nowMs)
  const reached = (tick: number) =>
    stop === 'at once'
      ? true
      : stop === 'after one tick'
        ? tick === 1
        : stop === 'part way'
          ? state.meters > layout.lengthMeters / 2
          : state.finished

  for (let tick = 0; !reached(tick); tick++) {
    if (tick > 500_000) throw new Error(`Never reached: ${stop}`)
    clock.advanceBy(100)
    const previous = state
    // Easing off near each corner, or not, is what a rider does with the pads.
    const easing = pedals === 'pedalling' && state.traps.brakingSince !== null
    state = routeTrainer
      ? routeTrainer.step(state, demoTick)
      : demoStep(
          state,
          {
            pedaling: !easing && !state.traps.spill,
            push: pedals !== 'pedalling' && !state.traps.spill,
          },
          false,
        )
    addLapTimes(lapTimes, previous, state)
    recorder?.setDistance(state.meters)
    // What the Route screen files with each sample: the climbs are timed from it.
    recorder?.setContext({
      rideSeconds: state.seconds,
      courseMeters: state.meters,
      speedKmh: state.speed * 3.6,
      elevationMeters: routeElevation(layout, state.meters),
    })
  }
  recorder?.stop()
  const end = routeRideEnd({
    state,
    forfeited: stop !== 'at the line',
    lapTimes,
    onTrainer: link !== null,
    trainerDistanceMeters: trainerMeters,
    recording: recorder?.recording(),
  })
  const { profile, report } = applyRouteRide(rider, end.result, day)
  return {
    profile,
    entry: routeEntry(layout, end, report, finishedAtMs, rider),
    recording: end.recording,
  }
}

/** `seconds` null rides to the end of the Plan; otherwise the rider Forfeits after that long. */
async function training(
  type: RideType,
  seconds: number | null,
  gear: Gear,
  { short = true, pedalling = true } = {},
): Promise<Made> {
  const clock = createSimulatedClock()
  let trainer
  if (gear === 'pads') {
    const pads = createPadTrainer(clock, ftp)
    const [device] = await pads.scan()
    await pads.connect(device!.id)
    pads.setPads({ pedaling: pedalling, push: false })
    trainer = pads
  } else trainer = await connect(clock, gear)
  const session = createRideSession({
    ride: buildRide({ type, minutes: 45, depth: 1, ftp, seed: 3, demo: short }),
    rig: rider.rig,
    ftp,
    trainer,
    clock,
    random: () => 0.5,
    now: () => finishedAtMs - 7_200_000 + clock.nowMs(),
  })
  if (seconds === null) {
    for (let i = 0; !session.view().result; i++) {
      if (i > 5_000) throw new Error('The Plan never ended')
      clock.advanceBy(5_000)
    }
  } else {
    clock.advanceBy(Math.round(seconds * 1000))
    session.forfeit()
  }
  const ride = session.view().result!
  const { profile, report } = applyRide(rider, ride, day)
  return {
    profile,
    entry: trainingEntry(ride, report, finishedAtMs, rider),
    recording: ride.recording,
  }
}

type RampStop = 'at once' | 'in the warm-up' | 'as the ramp starts' | 'scored early' | 'to the end'

async function ramp(stop: RampStop, gear: Gear, from: Profile = rider): Promise<Made> {
  const clock = createSimulatedClock()
  // The trainer's rider gives up at 300 W, which is what ends an ERG ramp.
  const link =
    gear === 'pads' ? null : await connect(clock, gear, (target) => (target > 300 ? 120 : target))
  const session = createRampSession({
    clock,
    ftp,
    ...(link
      ? { link }
      : { demo: { pedaling: () => true, legsFtp: demo.riderFtp, pace: demoPace } }),
  })
  const recorder = link ? createRideRecorder(() => finishedAtMs - 7_200_000 + clock.nowMs()) : null
  recorder?.setDistance(0)
  link?.subscribeTelemetry((sample) => recorder?.hear(sample))
  link?.subscribeDistance((meters) => recorder?.hearDistance(meters))
  let place = startTrack()
  clock.every(100, () => {
    place = advanceTrack(place, 0.1, 1)
    recorder?.setDistance(place.dogMeters)
  })
  const reached = () => {
    const view = session.view()
    return stop === 'at once'
      ? true
      : stop === 'in the warm-up'
        ? view.minutes > 1
        : stop === 'as the ramp starts'
          ? view.phase === 'ramp'
          : stop === 'scored early'
            ? view.test.t > 150
            : view.finished
  }
  // A trainer reporting nonsense never drops off, so its test is scored by hand.
  const scoreAt = gear === 'trainer reporting nonsense' ? 200 : Infinity
  for (let i = 0; !reached(); i++) {
    if (i > 100_000) throw new Error(`Never reached: ${stop}`)
    clock.advanceBy(100)
    if (session.view().test.t > scoreAt) session.endRamp()
  }
  if (stop === 'scored early') session.endRamp()
  recorder?.stop()
  const ride = rampRide({
    view: session.view(),
    onTrainer: link !== null,
    recorder,
    virtualDistanceMeters: place.dogMeters,
  })
  session.stop()
  const { profile, earnings } = applyRampTest(from, ride, day)
  return {
    profile,
    entry: rampEntry(ride, earnings, from.ftp, finishedAtMs, from),
    recording: ride.recording,
  }
}

const sizzle = routeById('route-sizzle')!
const loop = routes.find((route) => route.loop)!
/** A legend far past Rank 1,000 who is due an FTP Test, so finishing one brings a bonus Offer at that Rank. */
const legend: Profile = {
  ...rider,
  rep: 20_000_000,
  depths: { Threshold: 8, Endurance: 8, 'VO2 Max': 8 },
}

type Case = [string, () => Promise<Made>]

const raceStops: RaceStop[] = [
  'as the warm-up starts',
  'in the warm-up',
  'in the countdown',
  'just after GO',
  'part way',
  'at the line',
]
const races: Case[] = (['furnace', sizzle.id] as RaceTrackId[]).flatMap((track) =>
  raceStops.flatMap((stop) =>
    (['pads', 'trainer'] as Gear[]).map((gear): Case => [
      `a Race on ${track} left ${stop}, on ${gear}`,
      () => race(track, 1, stop, gear),
    ]),
  ),
)

const routeStops: RouteStop[] = ['at once', 'after one tick', 'part way', 'at the line']
const routeRides: Case[] = routeStops.flatMap((stop) =>
  (['pads', 'trainer'] as Gear[]).map((gear): Case => [
    `a Sizzle Ride left ${stop}, on ${gear}`,
    () => routeRide(sizzle, 1, stop, gear),
  ]),
)

const trainings: Case[] = (['Threshold', 'Endurance', 'VO2 Max'] as RideType[]).flatMap((type) =>
  (
    [
      ['at once', 0],
      ['after one second', 1],
      ['in the warm-up', 5],
      ['just into the first Challenge', 11],
      ['at the end of the Plan', null],
    ] as const
  ).flatMap(([when, seconds]) =>
    (['pads', 'trainer'] as Gear[]).map((gear): Case => [
      `a ${type} Ride left ${when}, on ${gear}`,
      () => training(type, seconds, gear),
    ]),
  ),
)

const ramps: Case[] = (
  ['at once', 'in the warm-up', 'as the ramp starts', 'scored early', 'to the end'] as RampStop[]
).flatMap((stop) =>
  (['pads', 'trainer'] as Gear[]).map((gear): Case => [
    `a Ramp Test left ${stop}, on ${gear}`,
    () => ramp(stop, gear),
  ]),
)

const others: Case[] = [
  [
    'a Route Ride over two laps of a loop, finished',
    () => routeRide(loop, 2, 'at the line', 'pads'),
  ],
  [
    'a Route Ride flat out into every Speed Trap',
    () => routeRide(sizzle, Math.min(2, maxLaps(sizzle)), 'at the line', 'pads', 'flat out'),
  ],
  [
    'a Race with the largest field, finished',
    () => race('furnace', 1, 'at the line', 'pads', raceTuning.mostField),
  ],
  [
    'a Race with the largest field, left in the countdown',
    () => race(sizzle.id as RaceTrackId, 1, 'in the countdown', 'trainer', raceTuning.mostField),
  ],
  ['a Route Ride with a strap', () => routeRide(sizzle, 1, 'part way', 'trainer and strap')],
  ['a Race with a strap', () => race('furnace', 1, 'part way', 'trainer and strap')],
  ['a Training Ride with a strap', () => training('Threshold', 120, 'trainer and strap')],
  ['a Ramp Test with a strap', () => ramp('to the end', 'trainer and strap')],
  [
    'a Training Ride on the full-length Plan',
    () => training('Threshold', null, 'trainer', { short: false }),
  ],
  [
    'a Training Ride where nobody pedals',
    () => training('VO2 Max', null, 'pads', { pedalling: false }),
  ],
  [
    'a Race of a million laps, left at once',
    () => race('furnace', 1_000_000, 'in the countdown', 'pads'),
  ],
  [
    'a Training Ride on a trainer reporting 32,767 W',
    () => training('Threshold', 120, 'trainer reporting nonsense'),
  ],
  [
    'a Ramp Test on a trainer reporting 32,767 W',
    () => ramp('to the end', 'trainer reporting nonsense'),
  ],
  ['a Ramp Test that brings an Offer past Rank 1,000', () => ramp('to the end', 'trainer', legend)],
]

function fakeFiles(): RideFiles {
  const kept = new Map<string, Uint8Array>()
  return {
    write: async (name, bytes) => {
      kept.set(name, bytes)
    },
    uri: async (name) => name,
    read: async (name) => kept.get(name)!,
    has: async (name) => kept.has(name),
    remove: async (name) => {
      kept.delete(name)
    },
  }
}

beforeEach(() => AsyncStorage.clear())

it.each([...races, ...routeRides, ...trainings, ...ramps, ...others])(
  'backs up and restores %s',
  async (_name, ride) => {
    const { profile, entry, recording } = await ride()
    const files = fakeFiles()
    await saveProfile(profile)
    expect(await saveRide(entry, recording, files)).toBe(true)
    const before = await loadRides()
    expect(before).toHaveLength(1)
    // A trainer Ride has its totals and a chart that reads back; a pad Ride has neither.
    const onTrainer = entry.trainerActiveSeconds !== null
    expect('peaks' in before[0]!).toBe(onTrainer)
    expect((await loadChart(entry.id, files)) !== null).toBe(onTrainer && recording !== undefined)
    expect(JSON.stringify(before)).not.toContain('heartRateBpm')

    const made = await createBackup(profile, new Date(finishedAtMs))
    expect(made).toMatchObject({ ok: true, leftOut: 0 })
    await AsyncStorage.clear()
    const checked = checkBackup(made.ok ? made.text : '')
    if (!checked.ok) throw new Error(checked.message)
    expect(
      await restoreBackup(checked.backup, { pendingSaves: Promise.resolve(), files }),
    ).toMatchObject({ ok: true })
    expect(await loadRides()).toEqual(before)
    expect(await loadProfile()).toEqual(profile)
  },
)

it('makes at least one Ride with a corner held by luck, so the cases above cover it', async () => {
  const { entry } = await routeRide(
    sizzle,
    Math.min(2, maxLaps(sizzle)),
    'at the line',
    'pads',
    'flat out',
  )
  expect(entry.kind === 'route' && entry.summary?.end.traps.some((trap) => trap.lucky)).toBe(true)
})

it('backs up and restores a finished trainer Ride with numbers, a best lap and climbs', async () => {
  const { entry } = await routeRide(sizzle, 1, 'at the line', 'trainer and strap')
  expect(entry).toMatchObject({
    hasHeartRate: true,
    numbers: expect.anything(),
    bestLap: { solo: true },
  })
  expect(entry.climbs!.length).toBeGreaterThan(0)
  await saveRide(entry, undefined, null)
  const made = await createBackup(rider, new Date(finishedAtMs))
  const checked = checkBackup(made.ok ? made.text : '')
  await AsyncStorage.clear()
  if (!checked.ok) throw new Error(checked.message)
  await restoreBackup(checked.backup, { pendingSaves: Promise.resolve(), files: fakeFiles() })
  const [restored] = await loadRides()
  expect(restored).toEqual(entry)
})
