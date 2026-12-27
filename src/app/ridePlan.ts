import { buildPlan, type LevelType as PlanType, type Plan, type PlanPhase } from '../core/plan'
import { regions, type LevelType } from '../design/theme'
import type { RivalQuirk } from '../game/challengeSim'
import { rideRepScale } from '../progression/rep'
import { layouts, type TrackId } from '../race/layouts'
import type { TrackLayout } from '../race/trackProgress'

export const demo = {
  /** A demo Ride's phases. Recovery is long enough to read three Upgrades. */
  phaseSeconds: { warmUp: 4, challenge: 60, recovery: 15, coolDown: 3 } satisfies Record<
    PlanPhase['kind'],
    number
  >,
  /** The simulated rider's real FTP, for the Ramp Test to find. */
  riderFtp: 265,
} as const

export type RideType = LevelType

type RideTypeInfo = {
  region: string
  track: TrackId
  layout: TrackLayout
  boss: { name: string; quirk: RivalQuirk; quirkText: string; pace: number; pacePerDepth: number }
  /** One line on how to win here. */
  hint: string
}

export const rideTypes: Record<RideType, RideTypeInfo> = {
  Threshold: {
    region: regions.Threshold.name,
    track: 'furnace',
    layout: layouts.furnace,
    boss: {
      name: 'Big Ember',
      quirk: 'closer',
      quirkText: 'Furnace District Boss: a brutal last third',
      pace: 1.06,
      pacePerDepth: 0.02,
    },
    hint: 'Hold your target for a Pass. Ride harder to catch your Rival.',
  },
  Endurance: {
    region: regions.Endurance.name,
    track: 'blue-hour',
    layout: layouts['blue-hour'],
    boss: {
      name: 'Harbor Mistress',
      quirk: 'steady',
      quirkText: 'Blue Hour Boss: never slows down',
      pace: 1.04,
      pacePerDepth: 0.015,
    },
    hint: 'Easy watts, all race long. Ride a little harder to catch your Rival.',
  },
  'VO2 Max': {
    region: regions['VO2 Max'].name,
    track: 'violet-heights',
    layout: layouts['violet-heights'],
    boss: {
      name: 'Duchess Volt',
      quirk: 'starter',
      quirkText: 'Violet Heights Boss: attacks from the gun',
      pace: 1.05,
      pacePerDepth: 0.02,
    },
    hint: 'Short and savage. Hold your target for a Pass, and save some legs for when the Rival fades.',
  },
}

/** Ride lengths in minutes, from the PRD. Each one has a Plan. */
export const rideDurations: Record<RideType, readonly number[]> = {
  Endurance: [45, 60, 90, 120],
  Threshold: [30, 45, 60, 75],
  'VO2 Max': [30, 45, 60, 75],
}

const planTypes: Record<RideType, PlanType> = {
  Endurance: 'endurance',
  Threshold: 'threshold',
  'VO2 Max': 'vo2Max',
}

export type PlannedRival = {
  name: string
  quirk: RivalQuirk
  quirkText: string
  rivalPace: number
  /** The rival's rim light and trail color. */
  tint: string
} & ({ isBoss: false } | { isBoss: true; bossType: RideType })

export type BuiltRide = {
  type: RideType
  depth: number
  /** What is ridden. In a demo its phases are shortened. */
  plan: Plan
  /** The full-length Plan, for minutes and Rep. */
  credited: Plan
  /** Evens out Challenge Rep between Regions. */
  repScale: number
  /** One per Challenge; the last is the Region Boss. */
  rivals: PlannedRival[]
  /** The Upgrade choice closes this long before the next Challenge. */
  choiceLeadMs: number
}

const rivals: { name: string; quirk: RivalQuirk; quirkText: string }[] = [
  { name: 'Sparky', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Tread', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Moxie', quirk: 'closer', quirkText: 'Saves it for the finish' },
  { name: 'Rocket', quirk: 'starter', quirkText: 'Jumps early, fades late' },
  { name: 'Biscuit', quirk: 'steady', quirkText: 'Never changes pace' },
  { name: 'Nova', quirk: 'closer', quirkText: 'Saves it for the finish' },
]

export function buildRide({
  type,
  minutes,
  depth,
  ftp,
  seed,
  demo: short,
}: {
  type: RideType
  minutes: number
  depth: number
  ftp: number
  seed: number
  demo: boolean
}): BuiltRide {
  const credited = buildPlan({
    levelType: planTypes[type],
    durationMinutes: minutes,
    depth,
    ftpWatts: ftp,
    seed,
  })
  const plan = short
    ? {
        ...credited,
        drills: [],
        phases: credited.phases.map((p) => ({
          ...p,
          durationMs: demo.phaseSeconds[p.kind] * 1000,
        })),
      }
    : credited
  const count = credited.phases.filter((p) => p.kind === 'challenge').length
  return {
    type,
    depth,
    plan,
    credited,
    repScale: rideRepScale(count, minutes),
    rivals: planRivals(type, count, depth, seed),
    choiceLeadMs: short ? 0 : 30_000,
  }
}

function planRivals(type: RideType, count: number, depth: number, seed: number): PlannedRival[] {
  const { boss } = rideTypes[type]
  const list: PlannedRival[] = Array.from({ length: count - 1 }, (_, i) => ({
    ...rivals[(seed + i) % rivals.length]!,
    rivalPace: 1.02 + 0.01 * depth,
    isBoss: false,
    tint: '#AC8AFF',
  }))
  list.push({
    name: boss.name,
    quirk: boss.quirk,
    quirkText: boss.quirkText,
    rivalPace: boss.pace + boss.pacePerDepth * depth,
    isBoss: true,
    bossType: type,
    tint: regions[type].accent,
  })
  return list
}

/** Minutes of the full-length Ride that `riddenMs` stands for; the same thing unless this is a demo. */
export function creditedMinutes({ plan, credited }: BuiltRide, riddenMs: number): number {
  let left = riddenMs
  let ms = 0
  for (const [i, phase] of plan.phases.entries()) {
    const share = Math.min(1, left / phase.durationMs)
    ms += share * credited.phases[i]!.durationMs
    left -= phase.durationMs
    if (left <= 0) break
  }
  return ms / 60_000
}
