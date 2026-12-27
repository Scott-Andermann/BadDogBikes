import { raceCourse } from './raceCourse'
import { recordsFromRides } from './recordsHall'
import type { RideEntry } from './rideHistory'

/** What an old entry says of its laps: how long each was. */
const raceOn = { race: { lapMeters: raceCourse('furnace').lapMeters } } as never
const routeOn = { end: { result: { lengthMeters: raceCourse('furnace').lapMeters } } } as never

const common = (id: number) => ({
  version: 1 as const,
  id,
  finishedAtMs: id,
  minutesRidden: 45,
  rep: 100,
  averageWatts: null,
  fitFile: null,
  trainerDistanceMeters: null,
  trainerActiveSeconds: null,
})

it('counts trainer time and measured distance on forfeits without counting their places or credited demo minutes', () => {
  const rides: RideEntry[] = [
    {
      ...common(1),
      kind: 'race',
      course: 'furnace',
      laps: 1,
      finished: false,
      seconds: 5,
      place: 1,
      fieldSize: 5,
      trainerDistanceMeters: 125,
      trainerActiveSeconds: 90,
    },
    {
      ...common(2),
      kind: 'race',
      course: 'furnace',
      laps: 1,
      finished: true,
      seconds: 45,
      place: 1,
      fieldSize: 5,
    },
    {
      ...common(3),
      kind: 'race',
      course: 'furnace',
      laps: 1,
      finished: true,
      seconds: 40,
      place: 2,
      fieldSize: 5,
      trainerDistanceMeters: 0,
      trainerActiveSeconds: 40,
    },
    {
      ...common(4),
      kind: 'race',
      course: 'furnace',
      laps: 2,
      finished: true,
      seconds: 70,
      place: 4,
      fieldSize: 5,
      trainerActiveSeconds: 70,
    },
  ]
  const records = recordsFromRides(rides)
  expect(records).toMatchObject({
    trainerActiveSeconds: 200,
    trainerDistanceMeters: 125,
    trainerDistanceRides: 2,
    trainerRides: 3,
    raceFinishes: 3,
    raceWins: 1,
    racePodiums: 2,
  })
  expect(records.raceBests.map((ride) => ride.id)).toEqual([3, 4])
})

it('keeps the deepest boss clear and fastest completed route per lap count across separate rides', () => {
  const boss = (id: number, depth: number, bossWon: boolean): RideEntry => ({
    ...common(id),
    kind: 'training',
    rideType: 'Threshold',
    depth,
    bossWon,
    challenges: 5,
    passes: 5,
    forfeited: false,
  })
  const route = (id: number, laps: number, finishSeconds: number | null): RideEntry => ({
    ...common(id),
    trainerActiveSeconds: 80,
    kind: 'route',
    routeId: 'road',
    laps,
    finishSeconds,
    isBest: false,
  })
  const records = recordsFromRides([
    boss(7, 1, true),
    boss(6, 6, false),
    boss(5, 3, true),
    boss(4, 1, true),
    route(3, 1, null),
    route(2, 1, 90),
    route(1, 1, 80),
    route(0, 2, 180),
  ])
  expect(records.trainerDistanceMeters).toBeNull()
  expect(records.bosses.get('Threshold')).toMatchObject({
    clears: 3,
    first: { id: 4 },
    deepest: { id: 5 },
  })
  expect(records.routeBests.map((ride) => ride.id)).toEqual([1, 0])
})

it('gives a Ride on the pads no Race or Route best, though its win and podium count', () => {
  const race = (id: number, seconds: number, trainerActiveSeconds: number | null): RideEntry => ({
    ...common(id),
    trainerActiveSeconds,
    kind: 'race',
    course: 'furnace',
    laps: 1,
    finished: true,
    seconds,
    place: 1,
    fieldSize: 5,
  })
  const route = (
    id: number,
    finishSeconds: number,
    trainerActiveSeconds: number | null,
  ): RideEntry => ({
    ...common(id),
    trainerActiveSeconds,
    kind: 'route',
    routeId: 'road',
    laps: 1,
    finishSeconds,
    isBest: true,
  })
  const records = recordsFromRides([
    race(1, 20, null),
    race(2, 45, 45),
    route(3, 30, null),
    route(4, 80, 80),
  ])
  expect(records.raceBests.map((ride) => ride.id)).toEqual([2])
  expect(records.routeBests.map((ride) => ride.id)).toEqual([4])
  expect(records).toMatchObject({ raceWins: 2, racePodiums: 2, raceFinishes: 2 })
})

it('compares lap records across route rides and races on the same course', () => {
  const route: RideEntry = {
    ...common(1),
    trainerActiveSeconds: 80,
    summary: routeOn,
    kind: 'route',
    routeId: 'furnace',
    laps: 1,
    finishSeconds: 80,
    isBest: false,
  }
  const race: RideEntry = {
    ...common(2),
    trainerActiveSeconds: 90,
    summary: raceOn,
    kind: 'race',
    course: 'furnace',
    laps: 1,
    finished: true,
    seconds: 90,
    place: 2,
    fieldSize: 4,
  }
  expect(recordsFromRides([race, route]).raceLapBests).toEqual([
    { ride: route, lap: 1, seconds: 80 },
  ])
  expect(recordsFromRides([race, { ...route, finishSeconds: 100 }]).raceLapBests).toEqual([
    { ride: race, lap: 1, seconds: 90 },
  ])
})

it('leaves pad laps out of the lap records and counts Time Trial laps', () => {
  const pads: RideEntry = {
    ...common(1),
    summary: raceOn,
    kind: 'race',
    course: 'furnace',
    laps: 1,
    finished: true,
    seconds: 20,
    place: 1,
    fieldSize: 4,
  }
  const trial: RideEntry = {
    ...common(2),
    trainerActiveSeconds: 200,
    kind: 'route',
    routeId: 'furnace',
    laps: 2,
    finishSeconds: null,
    isBest: false,
    summary: {
      end: {
        result: {
          lengthMeters: 2 * raceCourse('furnace').lapMeters,
          lapTimes: [52, 48],
          timeTrial: { finished: true },
        },
      },
    } as never,
  }
  expect(recordsFromRides([pads, trial]).raceLapBests).toEqual([
    { ride: trial, lap: 2, seconds: 48 },
  ])
})

test('demo rides do not contribute to trainer-backed in-app distance', () => {
  const rides = [
    {
      ...common(1),
      kind: 'ramp' as const,
      ftp: null,
      virtualDistanceMeters: 1000,
      trainerActiveSeconds: null,
    },
    {
      ...common(2),
      kind: 'ramp' as const,
      ftp: null,
      virtualDistanceMeters: 500,
      trainerActiveSeconds: 60,
    },
  ]
  expect(recordsFromRides(rides).virtualDistanceMeters).toBe(500)
})
