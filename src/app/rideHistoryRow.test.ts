import type { RideEntry } from './rideHistory'
import { describeRide, formatMinutes } from './rideHistoryRow'

const base = {
  version: 1,
  id: 1,
  finishedAtMs: 1,
  minutesRidden: 10,
  rep: 5,
  averageWatts: null,
  fitFile: null,
  trainerDistanceMeters: null,
  trainerActiveSeconds: null,
} as const

describe('describeRide', () => {
  it('names a Route or track that no longer exists instead of failing', () => {
    expect(
      describeRide({
        ...base,
        kind: 'route',
        routeId: 'deleted-route',
        laps: 1,
        finishSeconds: 65,
        isBest: true,
      }),
    ).toEqual({ title: 'Route Ride · Removed course · 1 lap', outcome: '1:05 · best' })
    expect(
      describeRide({
        ...base,
        kind: 'race',
        course: 'deleted' as never,
        laps: 2,
        finished: true,
        place: 2,
        fieldSize: 4,
        seconds: 1,
      }).title,
    ).toBe('Race · Removed course · 2 laps')
  })

  it('tells a Forfeit and a Race left early from a finish', () => {
    const outcome = (entry: RideEntry) => describeRide(entry).outcome
    expect(
      outcome({
        ...base,
        kind: 'route',
        routeId: 'x',
        laps: 1,
        finishSeconds: null,
        isBest: false,
      }),
    ).toBe('Forfeited')
    expect(
      outcome({
        ...base,
        kind: 'training',
        rideType: 'Threshold',
        depth: 1,
        passes: 2,
        challenges: 3,
        bossWon: false,
        forfeited: true,
      }),
    ).toBe('Forfeited')
    expect(
      outcome({
        ...base,
        kind: 'race',
        course: 'furnace',
        laps: 1,
        finished: false,
        place: 3,
        fieldSize: 4,
        seconds: 30,
      }),
    ).toBe('Left early')
    expect(
      outcome({
        ...base,
        kind: 'race',
        course: 'furnace',
        laps: 1,
        finished: true,
        place: 3,
        fieldSize: 4,
        seconds: 30,
      }),
    ).toBe('3rd of 4')
  })
})

describe('a Time Trial row', () => {
  const trial = (finished: boolean, lapTimes: number[]): RideEntry => ({
    ...base,
    kind: 'route',
    routeId: 'x',
    laps: 2,
    finishSeconds: null,
    isBest: false,
    summary: {
      layout: { name: 'Sizzle', traps: [] },
      report: {} as never,
      end: {
        traps: [],
        result: {
          routeId: 'x',
          laps: 2,
          lapTimes,
          minutesRidden: 6,
          finishSeconds: null,
          lengthMeters: 2000,
          climbMeters: 0,
          timeTrial: { finished, bestLapSeconds: 60, attempts: 1 },
        },
      },
    },
  })

  it('shows its best lap, since it has no total time', () => {
    expect(describeRide(trial(true, [95, 90]))).toEqual({
      title: 'Time Trial · Sizzle · 2 laps',
      outcome: 'Best lap 1:30',
    })
    expect(describeRide(trial(false, [95])).outcome).toBe('Forfeited')
  })
})

describe('the difficulty a Race was ridden at', () => {
  const race = {
    ...base,
    kind: 'race',
    course: 'furnace',
    laps: 1,
    finished: true,
    place: 2,
    fieldSize: 4,
    seconds: 30,
  } as const

  it('is on the row when the Race recorded it, and left off when it did not', () => {
    const summary = (difficulty?: number) =>
      ({ courseName: 'Furnace', race: { difficulty }, report: {} }) as never
    expect(describeRide({ ...race, summary: summary(6) }).outcome).toBe('2nd of 4 · Difficulty 6')
    expect(describeRide({ ...race, summary: summary() }).outcome).toBe('2nd of 4')
    expect(describeRide(race).outcome).toBe('2nd of 4')
  })
})

describe('formatMinutes', () => {
  it('does not show a short Ride as 0 min', () => {
    expect(formatMinutes(0.4)).toBe('<1 min')
    expect(formatMinutes(29.6)).toBe('30 min')
  })
})
