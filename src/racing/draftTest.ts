// A repeatable Draft test (#117): one pacer holding a steady effort on a flat road, and the rider on its wheel.
import type { RouteLayout } from '../race/routes'
import { drafting, realKmh, speedAt } from './physics'
import { createRace, dogOf, stepRace, type Racer, type RaceState } from './raceSim'
import { raceRoad, steadySpeed } from './routeRace'

export type DraftRun = 'wheel' | 'alone' | 'dropBack'

/** How far behind the pacer each run starts, in track meters. */
const startGap: Record<DraftRun, number> = {
  wheel: drafting.wheel,
  alone: 20,
  dropBack: drafting.wheel,
}

export const draftRuns: { id: DraftRun; label: string; hint: (ftp: number) => string }[] = [
  {
    id: 'wheel',
    label: 'On the wheel',
    hint: () => 'Hold the wheel with as little power as you can.',
  },
  { id: 'alone', label: 'Alone', hint: () => `Hold the gap at about ${startGap.alone} m.` },
  {
    id: 'dropBack',
    label: 'Drop back',
    hint: (ftp) => `Ease off to about ${Math.round((ftp * 2) / 3)} W and let the wheel go.`,
  },
]

export const draftTestSeconds = 120
const averagedSeconds = 60

/** `gap` is in track meters to the nearest pacer and `draft` the share of air drag saved. */
export type DraftReading = { watts: number; kmh: number; gap: number; draft: number }
export type DraftResult = DraftReading & { run: DraftRun }

export type DraftTest = {
  run: DraftRun
  ftp: number
  race: RaceState
  /** Totals over the averaged part of the run. */
  sum: DraftReading & { steps: number }
}

/**
 * A road with the Route physics, to check the numbers on a slope (rise over run). `wheels` is how many pacers ride in
 * line ahead. Left out, the run is on a flat Region track behind one.
 */
export type DraftRoad = { slope: number; riderKg: number; wheels?: 1 | 2 }

/** The pacer holds the rider's FTP. */
const pacerEffort = 1
/** Longer than any run, so nobody reaches a finish. */
const endlessMeters = 1_000_000
const seed = 1

const evenRoad = (slope: number): RouteLayout => ({
  id: 'draft-test',
  name: 'Draft test',
  lengthMeters: endlessMeters,
  climbMeters: 0,
  stepMeters: endlessMeters,
  slopes: [slope],
  traps: [],
})

export function createDraftTest(run: DraftRun, ftp: number, on?: DraftRoad): DraftTest {
  const race = createRace(endlessMeters, seed)
  const road = on ? raceRoad(evenRoad(on.slope), 1, { ftp, riderKg: on.riderKg }) : null
  const speed = road ? steadySpeed(road, pacerEffort, on!.slope) : speedAt(pacerEffort)
  // Everyone is rolling already, so the first seconds are not spent catching up.
  const pacers = race.racers
    .slice(1, 1 + (on?.wheels ?? 1))
    .map((npc, i): Racer => ({ ...npc, speed, meters: i * drafting.wheel, holds: pacerEffort }))
  return {
    run,
    ftp,
    sum: { watts: 0, kmh: 0, gap: 0, draft: 0, steps: 0 },
    race: {
      ...race,
      road,
      cardsEnabled: false,
      racers: [{ ...dogOf(race), speed, meters: -startGap[run] }, ...pacers],
    },
  }
}

export const draftTestDone = ({ race }: DraftTest): boolean => race.t > draftTestSeconds - 1e-6

export function stepDraftTest(test: DraftTest, dt: number, effort: number): DraftTest {
  if (draftTestDone(test)) return test
  const next = { ...test, race: stepRace(test.race, dt, effort) }
  if (next.race.t <= draftTestSeconds - averagedSeconds + 1e-6) return next
  const now = draftReading(next)
  const { sum } = test
  return {
    ...next,
    sum: {
      watts: sum.watts + now.watts,
      kmh: sum.kmh + now.kmh,
      gap: sum.gap + now.gap,
      draft: sum.draft + now.draft,
      steps: sum.steps + 1,
    },
  }
}

/** What the rider is doing now. */
export function draftReading({ race, ftp }: DraftTest): DraftReading {
  const dog = dogOf(race)
  // A Route's speeds are real ones already; a Region track's are drawn larger than life.
  const kmh = race.road ? dog.speed * 3.6 : realKmh(dog.speed)
  const gap = race.racers[1]!.meters - dog.meters
  return { watts: dog.effort * ftp, kmh, gap, draft: dog.draft }
}

/** The averages over the last minute, or null until the run is over. */
export function draftResult(test: DraftTest): DraftResult | null {
  const { watts, kmh, gap, draft, steps } = test.sum
  if (!draftTestDone(test)) return null
  return {
    run: test.run,
    watts: watts / steps,
    kmh: kmh / steps,
    gap: gap / steps,
    draft: draft / steps,
  }
}

export const draftHeadings = ['#', 'Run', 'Watts', 'km/h', 'Gap (m)', 'Draft']

/** The results as rows of columns, numbered in the order ridden. */
export const draftRows = (results: DraftResult[]): string[][] =>
  results.map((r, i) => [
    String(i + 1),
    draftRuns.find((x) => x.id === r.run)!.label,
    String(Math.round(r.watts)),
    r.kmh.toFixed(1),
    r.gap.toFixed(1),
    `${Math.round(r.draft * 100)}%`,
  ])

/** The results as tab-separated text, which pastes into a sheet or an issue. */
export const draftReport = (results: DraftResult[]): string =>
  [draftHeadings, ...draftRows(results)].map((row) => row.join('\t')).join('\n')
