// Makes the harness's sample Rides with the app's own sessions, sims and save code, so they are what the app would have
// stored. Everything is made up here: it reads no Backup, Ride file or stored data. Run through harness.js.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { writeFileSync } from 'fs'
import {
  freshAchievements,
  raceFacts,
  rampFacts,
  routeFacts,
  trainingFacts,
} from '../../src/app/achievements'
import { momentOf, rewardAchievements } from '../../src/app/achievementRewards'
import {
  applyRace,
  applyRampTest,
  applyRide,
  applyRouteRide,
  newProfile,
  type Profile,
} from '../../src/app/profile'
import { raceCourse } from '../../src/app/raceCourse'
import { chartFileName } from '../../src/app/rideChart'
import { deviceFiles } from '../../src/app/deviceFiles'
import {
  keepRide,
  keyPrefix,
  loadRides,
  raceEntry,
  rampEntry,
  routeEntry,
  trainingEntry,
  type RideEntry,
} from '../../src/app/rideHistory'
import { addLapTimes, raceResult, rampRide, routeRideEnd } from '../../src/app/rideResults'
import { buildRide, rideDurations, type RideType } from '../../src/app/ridePlan'
import { demoStep, demoTick } from '../../src/app/routeDemo'
import { saveProfile } from '../../src/app/storage'
import { createRideRecorder } from '../../src/core/ride-recorder'
import { createSimulatedClock, type SimulatedClock } from '../../src/core/simulated-clock'
import type { SimulatedLink } from '../../src/core/trainer-link'
import { createSimulatedTrainer } from '../../src/core/trainer-simulator'
import { createPadTrainer } from '../../src/game/padTrainer'
import { createRampSession } from '../../src/game/rampSession'
import { createRideSession } from '../../src/game/rideSession'
import type { RaceTrackId } from '../../src/race/protocol'
import { routeById } from '../../src/race/routes'
import { advanceTrack, startTrack } from '../../src/race/trackProgress'
import { freshRider, rideDemo } from '../../src/racing/demoRider'
import { createLapTimer } from '../../src/racing/lapTimer'
import {
  createRace,
  createRouteRace,
  dogOf,
  raceOver,
  settleRace,
  stepRace,
} from '../../src/racing/raceSim'
import { createTrainerRider } from '../../src/racing/trainerRider'
import { startRoute } from '../../src/route/routeSim'
import { createRouteTrainer } from '../../src/route/routeTrainer'
import { routeElevation } from '../../src/route/slope'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('../../src/app/deviceFiles', () => {
  const kept = new Map<string, Uint8Array>()
  return {
    deviceFiles: {
      write: async (name: string, bytes: Uint8Array) => {
        kept.set(name, bytes)
      },
      uri: async (name: string) => name,
      read: async (name: string) => kept.get(name)!,
      has: async (name: string) => kept.has(name),
      remove: async (name: string) => {
        kept.delete(name)
      },
      all: kept,
    },
    excludeRidesFromBackup: async () => {},
  }
})

const files = deviceFiles as NonNullable<typeof deviceFiles> & { all: Map<string, Uint8Array> }
const ftp = 250
const dayMs = 24 * 60 * 60 * 1000
const startOfToday = new Date().setHours(8, 0, 0, 0)

/** `null` rides on the on-screen pads. */
type Sensors = { strap: boolean } | null
const trainerAndStrap = { strap: true }
const trainerOnly = { strap: false }

let profile: Profile = {
  ...newProfile(),
  ftp,
  ftpSource: 'entered',
  achievements: freshAchievements(),
}

/** A made-up trainer: it follows the app's target unless `watts` says otherwise. */
async function connect(
  clock: SimulatedClock,
  strap: boolean,
  watts: (target: number) => number = (target) => target,
) {
  const base = createSimulatedTrainer(clock, 'perfect')
  let meters = 0
  let ticks = 0
  const heard = new Set<(total: number) => void>()
  const link: SimulatedLink & { subscribeDistance(listener: (total: number) => void): () => void } =
    {
      ...base,
      subscribeTelemetry: (listener) =>
        base.subscribeTelemetry((sample) => {
          ticks++
          const powerWatts = Math.max(
            0,
            Math.round(watts(sample.powerWatts) * (1 + 0.04 * Math.sin(ticks / 9))),
          )
          listener({
            ...sample,
            powerWatts,
            ...(strap && {
              heartRateBpm: Math.round(105 + powerWatts / 5 + 6 * Math.sin(ticks / 70)),
            }),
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

/** When a Ride finished and the day it counts for. */
function when(daysAgo: number) {
  const atMs = startOfToday - daysAgo * dayMs
  const d = new Date(atMs)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { atMs, day }
}

/** Saves as App does at the end of a Ride. */
async function keep(entry: RideEntry, recording: Parameters<typeof keepRide>[1]) {
  const saved = await keepRide(entry, recording, {
    pending: Promise.resolve(),
    tell: (title) => {
      throw new Error(title)
    },
  })
  await saveProfile(profile)
  return saved.entry
}

/** `short` is the demo's Plan of 60 s Challenges, which is much quicker to make. */
async function training(daysAgo: number, type: RideType, sensors: Sensors, short = true) {
  const { atMs, day } = when(daysAgo)
  const clock = createSimulatedClock()
  let trainer
  if (sensors) trainer = await connect(clock, sensors.strap)
  else {
    const pads = createPadTrainer(clock, ftp)
    const [device] = await pads.scan()
    await pads.connect(device!.id)
    pads.setPads({ pedaling: true, push: false })
    trainer = pads
  }
  const session = createRideSession({
    ride: buildRide({
      type,
      minutes: rideDurations[type][0]!,
      depth: profile.depths[type],
      ftp,
      seed: profile.rideCount,
      demo: short,
    }),
    rig: profile.rig,
    ftp,
    trainer,
    clock,
    random: () => 0.5,
    now: () => atMs - 3_600_000 + clock.nowMs(),
  })
  for (let i = 0; !session.view().result; i++) {
    if (i > 5_000) throw new Error('The Plan never ended')
    clock.advanceBy(5_000)
  }
  const ride = session.view().result!
  const earned = applyRide(profile, ride, day)
  const { profile: next, report } = rewardAchievements(
    earned.profile,
    earned.report,
    trainingFacts(ride, earned.report, momentOf(earned.profile, earned.report, day, atMs)),
  )
  const entry = trainingEntry(ride, report, atMs, profile)
  profile = next
  return keep(entry, ride.recording)
}

async function race(daysAgo: number, track: RaceTrackId, sensors: Sensors) {
  const { atMs, day } = when(daysAgo)
  const course = raceCourse(track)
  const clock = createSimulatedClock()
  let state = course.route
    ? createRouteRace(course.route, 1, profile, 7, sensors !== null)
    : createRace(course.lapMeters, 7)
  const link = sensors && (await connect(clock, sensors.strap))
  const legs = link && createTrainerRider(link, ftp, clock.nowMs)
  const recorder = link ? createRideRecorder(() => atMs - 3_600_000 + clock.nowMs()) : null
  recorder?.setDistance(0)
  link?.subscribeTelemetry((sample) => recorder?.hear(sample))
  let pads = freshRider()
  const lapTimer = createLapTimer(course.lapMeters, 1)
  for (let tick = 0; !raceOver(state); tick++) {
    if (tick > 200_000) throw new Error('The Race never ended')
    clock.advanceBy(100)
    if (legs) legs.steer(false)
    else {
      const going = !dogOf(state).traps.spill
      pads = rideDemo(pads, { pedal: going, push: going }, 1, 0.1, 0)
    }
    const next = stepRace(state, 0.1, legs ? legs.effort() : pads.effort, legs?.cadence())
    recorder?.setDistance(dogOf(next).meters)
    lapTimer.record(state, next)
    state = next
  }
  recorder?.stop()
  const result = raceResult({
    race: state.road ? settleRace(state) : state,
    track,
    laps: 1,
    lapMeters: course.lapMeters,
    lapTimes: lapTimer.times,
    warmupSeconds: 0,
    onTrainer: sensors !== null,
    recorder,
    virtualDistanceMeters: dogOf(state).meters,
  })
  const earned = applyRace(profile, result, day)
  const { profile: next, report } = rewardAchievements(
    earned.profile,
    earned.report,
    raceFacts(result, momentOf(earned.profile, earned.report, day, atMs)),
  )
  const entry = raceEntry(result, report, atMs, profile)
  profile = next
  return keep(entry, result.recording)
}

/** One lap, at about `watts` on a trainer, easing off where a Speed Trap asks for it. */
async function routeRide(daysAgo: number, routeId: string, watts: number, sensors: Sensors) {
  const { atMs, day } = when(daysAgo)
  const layout = routeById(routeId)!
  const clock = createSimulatedClock()
  let state = startRoute(layout, profile, 1, { seed: 7 })
  const lapTimes: number[] = []
  const coasting = () => state.traps.brakingSince !== null || !!state.traps.spill
  const link = sensors && (await connect(clock, sensors.strap, () => (coasting() ? 0 : watts)))
  const recorder = link ? createRideRecorder(() => atMs - 3_600_000 + clock.nowMs()) : null
  recorder?.setDistance(0)
  link?.subscribeTelemetry((sample) => recorder?.hear(sample))
  const routeTrainer = link && createRouteTrainer(link, ftp, clock.nowMs)
  for (let tick = 0; !state.finished; tick++) {
    if (tick > 500_000) throw new Error('The Route never ended')
    clock.advanceBy(100)
    const previous = state
    state = routeTrainer
      ? routeTrainer.step(state, demoTick)
      : demoStep(state, { pedaling: !coasting(), push: false }, false)
    addLapTimes(lapTimes, previous, state)
    recorder?.setDistance(state.meters)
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
    forfeited: false,
    lapTimes,
    onTrainer: sensors !== null,
    trainerDistanceMeters: recorder?.distanceMeters(),
    recording: recorder?.recording(),
  })
  const earned = applyRouteRide(profile, end.result, day)
  const { profile: next, report } = rewardAchievements(
    earned.profile,
    earned.report,
    routeFacts(end, momentOf(earned.profile, earned.report, day, atMs)),
  )
  const entry = routeEntry(layout, end, report, atMs, profile)
  profile = next
  return keep(entry, end.recording)
}

async function rampTest(daysAgo: number, sensors: { strap: boolean }) {
  const { atMs, day } = when(daysAgo)
  const clock = createSimulatedClock()
  // The rider gives up at 310 W, which is what ends an ERG ramp.
  const link = await connect(clock, sensors.strap, (target) => (target > 310 ? 90 : target))
  const session = createRampSession({ clock, ftp, link })
  const recorder = createRideRecorder(() => atMs - 3_600_000 + clock.nowMs())
  recorder.setDistance(0)
  link.subscribeTelemetry((sample) => recorder.hear(sample))
  let place = startTrack()
  clock.every(100, () => {
    place = advanceTrack(place, 0.1, 1)
    recorder.setDistance(place.dogMeters)
  })
  for (let i = 0; !session.view().finished; i++) {
    if (i > 100_000) throw new Error('The Ramp Test never ended')
    clock.advanceBy(100)
  }
  recorder.stop()
  const ride = rampRide({
    view: session.view(),
    onTrainer: true,
    recorder,
    virtualDistanceMeters: place.dogMeters,
  })
  session.stop()
  const earned = applyRampTest(profile, ride, day)
  const { profile: next, report } = rewardAchievements(
    earned.profile,
    earned.earnings,
    rampFacts(ride, profile.ftp, momentOf(earned.profile, earned.earnings, day, atMs)),
  )
  const entry = rampEntry(ride, report, profile.ftp, atMs, profile)
  profile = next
  return keep(entry, ride.recording)
}

/** As saved before Rides had charts, stored numbers or summaries: the FIT file, if any, and the row. */
async function makeOld(entry: RideEntry) {
  const old: Record<string, unknown> = { ...entry }
  for (const added of [
    'summary',
    'numbers',
    'peaks',
    'bestLap',
    'climbs',
    'milestones',
    'riderFtp',
    'riderKg',
    'hasHeartRate',
    'virtualDistanceMeters',
  ])
    delete old[added]
  await AsyncStorage.setItem(keyPrefix + entry.id, JSON.stringify(old))
  await files.remove(chartFileName(entry.id))
}

const hasBestLap = (entry: RideEntry) =>
  entry.milestones?.some((m) => m.kind === 'bestLap') === true

it('writes the sample Rides', async () => {
  const out = process.env.HARNESS_SEED
  if (!out) throw new Error('HARNESS_SEED names the file to write.')

  await makeOld(await training(40, 'Threshold', trainerOnly))
  await makeOld(await race(38, 'furnace', null))
  // One full-length Plan, long enough for weighted power and longer power bests.
  await training(20, 'Threshold', trainerAndStrap, false)
  await training(16, 'Endurance', trainerOnly)
  await training(12, 'VO2 Max', null)
  // Barricade is a loop with no Speed Traps: a first best lap, a slower one, then a new best.
  await routeRide(10, 'route-barricade', 200, trainerAndStrap)
  const slower = await routeRide(8, 'route-barricade', 170, trainerOnly)
  const best = await routeRide(6, 'route-barricade', 240, trainerAndStrap)
  await routeRide(5, 'route-sizzle', 180, null)
  await race(4, 'furnace', trainerAndStrap)
  await race(3, 'route-crit', null)
  await rampTest(1, trainerAndStrap)

  expect(hasBestLap(slower)).toBe(false)
  expect(hasBestLap(best)).toBe(true)
  expect(await loadRides()).toHaveLength(12)

  const storage = Object.fromEntries(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))
  const saved = [...files.all].map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')])
  // Each run is a new version, so a page seeded by an older run is seeded again.
  writeFileSync(out, JSON.stringify({ version: String(Date.now()), storage, files: saved }))
}, 120_000)
