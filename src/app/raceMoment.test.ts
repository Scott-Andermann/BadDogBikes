import type { createRideRecorder } from '../core/ride-recorder'
import { createRaceGaps } from '../racing/raceGaps'
import { createRace, type RaceState } from '../racing/raceSim'
import { recordMoment } from './raceMoment'

function fakeRecorder() {
  const context: unknown[] = []
  const marks: unknown[][] = []
  const log = {
    setContext: (next: unknown) => context.push(next),
    mark: (...mark: unknown[]) => marks.push(mark),
  } as unknown as ReturnType<typeof createRideRecorder>
  return { log, context, marks }
}

/** A Race with the Dog last and Rivals at 30, 20 and 10 m, `t` seconds in. */
function at(t: number, change: (r: RaceState['racers'][number], i: number) => object = () => ({})) {
  const race = createRace(4000, 1, {}, 4)
  const meters = [5, 30, 20, 10]
  return {
    ...race,
    t,
    racers: race.racers.map((x, i) => {
      const moved = { ...x, meters: meters[i]!, speed: 10 }
      return { ...moved, ...change(moved, i) }
    }),
  }
}

const attack = { kind: 'attack' } as RaceState['racers'][number]['move']

it('files each step under the Dog’s own place and gap to the leader', () => {
  const gaps = createRaceGaps()
  // The front passed 5 m at 1 s.
  gaps.record(at(1, (_, i) => ({ meters: i === 1 ? 5 : 0 })))
  const after = at(4)
  gaps.record(after)
  const { log, context } = fakeRecorder()
  recordMoment(log, gaps, at(3), after)
  expect(context).toEqual([
    { rideSeconds: 4, courseMeters: 5, speedKmh: 36, gapSeconds: 3, place: 4 },
  ])
})

it('marks a Rival’s attack and the Dog’s spill once, as each starts', () => {
  const calm = at(1)
  const name = calm.racers[2]!.name
  const busy = at(2, (x, i) =>
    i === 2 ? { move: attack } : i === 0 ? { traps: { ...x.traps, spill: { until: 9 } } } : {},
  )
  const { log, marks } = fakeRecorder()
  recordMoment(log, createRaceGaps(), calm, busy)
  expect(marks).toEqual([['rivalAttack', name], ['spill']])
  marks.length = 0
  recordMoment(log, createRaceGaps(), busy, busy)
  expect(marks).toEqual([])
})
