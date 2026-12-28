// A Race: the rider and a field of NPCs over a set distance. Pure and seeded, so the same inputs give the same Race.
// There is no Plan here (ADR 0008), so drafting and cards may ease the load.
// After changing how riders move, run `npm run race:sweep` (docs/race-sweep.md).
import { answerAttacks, attacking, markAttacks, type Attack, type Sense } from './attacks'
import { freeloaded, markBreakaway, nextDeal, partnersOf, roadGroups, type Deal } from './breakaway'
import { card, cardTuning, earn, type CardId } from './cards'
import { chaseNews, chasingRole, markChase, type Chase, type ChaseNews } from './chase'
import { clampDifficulty, difficultyTuning, npcStrength } from './difficulty'
import { travelScale, type RouteLayout } from '../race/routes'
import { rideMeters, routeSlope, routeTuning } from '../route/routeSim'
import {
  brakePoint,
  brakedSpeed,
  judgeTraps,
  lastCornerExit,
  speedBeforeBraking,
  startTraps,
  tumble,
  upcoming,
  type TrapRider,
  type TrapState,
} from '../route/speedTraps'
import { drafting, draftSaving, effortFor, ftpSpeed, speedAt } from './physics'
import {
  fileEnd,
  fileOffset,
  fileSteps,
  mergeRoom,
  outsideFile,
  cross,
  sharesFile,
  roadGap,
  twoFileWidth,
  type FileStep,
} from './raceFiles'
import {
  effortToGain,
  flatPace,
  flatView,
  lapSeconds,
  lateBrake,
  paceSeconds,
  pull,
  raceRoad,
  steadySpeed,
  type RaceRoad,
} from './routeRace'
import {
  chooseMove,
  field,
  rideMove,
  sprintsOut,
  tire,
  legTuning,
  tactics,
  unansweredFor,
  type Move,
  type RivalId,
  type RivalProfile,
  type Style,
  type View,
} from './tactics'
import { standardRider, type RaceTraits } from './traits'

/** What everyone's gear is worth. Anyone left out rides as a `standardRider`. */
export type FieldTraits = { rider?: RaceTraits } & Partial<Record<RivalId, RaceTraits>>

export type Racer = {
  id: string
  name: string
  /** null for the rider's Dog. */
  style: Style | null
  profile: RivalProfile | null
  meters: number
  speed: number
  /** Share of the rider's FTP being ridden. */
  effort: number
  cadence?: number
  /** Share of air drag saved right now. */
  draft: number
  /** Out of the line and into the wind, passing or dropping back. */
  wide: boolean
  lateral?: number
  /** The file the rider is moving to; unset until the first step. */
  file?: number
  /** Pulled over at the roadside after stopping, out of everyone's way. */
  aside?: boolean
  legs: number
  tired: boolean
  move: Move
  nextThink: number
  frontSince: number | null
  lastAttackEnd: number
  /** Race time at the finish line. */
  finishedAt: number | null
  /** Speed Traps taken, on a Route. */
  traps: TrapState
  /** Seconds this NPC will brake late into its next corner. */
  late: number
  /** What this racer's gear changes. */
  traits: RaceTraits
  /** In the group that has got away from the head of the Race. */
  inBreakaway: boolean
  /** Race time this rider got to the head of the breakaway, or null anywhere else. */
  headSince: number | null
  /** Race time this rider started pedaling a turn at the head of the breakaway, or null. */
  workSince: number | null
  /** Race time this rider last had a turn at the head of the breakaway, or joined it. */
  turnAt: number
  /** Race times of this NPC's last turns. */
  pulls: number[]
  /** How this NPC stands with its partners. */
  deal: Deal | null
  /** In a breakaway with someone. */
  paired: boolean
  /** What this rider had when its last partnership split. */
  apart: { since: number; deal: Deal | null; pulls: number[]; turnAt: number } | null
  /** Pulling away since this time, from these riders, but not yet for long enough to be an Attack. */
  burst: { since: number; speed: number; group: string[] } | null
  /** This rider's latest Attack. */
  attack: Attack | null
  /** Race time until which this NPC lets an Attack go rather than chase it. */
  letGoUntil: number
  /** Behind a breakaway: whether this rider works to bring it back, and how its group stands. */
  chase: Chase | null
  /** The news of that chase, kept for the rider's Dog only. */
  chaseNews: ChaseNews | null
}

export type ActiveCard = { id: CardId; until: number; target?: string; speed?: number }

export type RaceState = {
  t: number
  raceMeters: number
  /** The Route being raced, or null on a Region track, which is flat and has no Speed Traps. */
  road: RaceRoad | null
  widthMeters?: number
  lapMeters?: number
  /** Index 0 is always the rider. */
  racers: Racer[]
  cardsEnabled: boolean
  hand: CardId[]
  meter: number
  active: ActiveCard[]
  cardsPlayed: number
  seed: number
  /** The level being raced, from 1 to 10. */
  difficulty: number
  /** Racing seconds at each level so far, indexed by level. */
  levelSeconds: number[]
  /** Too near the finish for the level to change. */
  levelLocked: boolean
}

export const raceTuning = {
  /** Riders in a Race, the rider included. Four until ten hold 60 fps on physical phones (#78). */
  fieldSize: 4,
  leastField: 4,
  mostField: 10,
  /** How long speed takes to settle: quick to brake onto a wheel, slow to roll to a stop. */
  accelerate: 2.5,
  coast: 6,
  brake: 0.7,
  /**
   * On the brakes for a corner, a rider behind a wheel eases for it early, but the wheel alone never takes them under
   * `floor` of the corner's speed. Without that, each rider in a long line brakes harder than the one ahead (#122).
   * One who is nearly overlapping still drops a little under that, or under a slower wheel, to open the gap.
   */
  cornerWheel: {
    /** Meters before the brake point where this starts. */
    from: 100,
    /** Never sooner than this many meters past the start, so the grid can spread out first. */
    clear: 50,
    floor: 0.55,
    /** Speed shed for each meter inside a wheel, per second. `drafting` riding uses 0.6. */
    gain: 1.2,
    /** Seconds of closing speed that count against the gap. */
    anticipate: 0.15,
    /** Closer than this many meters is nearly overlapping: a bike is about 1.7 m. */
    room: 2.4,
    /** Speed dropped under the floor for each meter inside `room`, per second. */
    open: 0.6,
    /** The floor only follows a wheel going at least this fast (m/s). */
    rolling: 1.2,
  },
  /** Passing needs a rider to be this much faster alone than the wheel ahead. */
  passMargin: 1.012,
  /** Below this speed (m/s), an unpowered Dog is too slow for rivals to follow. */
  stoppedSpeed: 1,
  /** Seconds after the start before a Dog that is barely moving pulls over. */
  startGrace: 2,
  /** Seconds between an NPC's decisions: between `thinkLeast` and `thinkMost`. */
  thinkLeast: 1,
  thinkMost: 3,
} as const

/** A small seeded generator whose whole state is one number, so it can live in the Race's state. */
function draws(seed: number): { next: () => number; seed: () => number } {
  let a = seed >>> 0
  return {
    next: () => {
      a = (a + 0x6d2b79f5) >>> 0
      let x = Math.imul(a ^ (a >>> 15), 1 | a)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    },
    seed: () => a,
  }
}

/** A Race on a Route, over its hills and Speed Traps. */
export const createRouteRace = (
  layout: RouteLayout,
  laps: number,
  rider: { ftp: number; riderKg: number },
  seed: number,
  trainer = false,
  traits: FieldTraits = {},
  fieldSize: number = raceTuning.fieldSize,
  easeOff = false,
  widthMeters = layout.widthMeters ?? 0,
  difficulty: number = difficultyTuning.initial,
): RaceState => {
  const race = createRace(
    rideMeters({ layout, laps }),
    seed,
    traits,
    fieldSize,
    widthMeters,
    undefined,
    { difficulty, minutes: (laps * lapSeconds({ layout, ...rider })) / 60 },
  )
  const grid = [...race.racers].sort(
    (a, b) => b.meters - a.meters || (b.lateral ?? 0) - (a.lateral ?? 0),
  )
  const back = grid.at(-1)!.meters
  const restrictedGrid =
    race.widthMeters !== undefined && fileEnd(layout, back, twoFileWidth) <= mergeRoom
  return {
    ...race,
    ...(restrictedGrid && {
      racers: race.racers.map((x) => ({
        ...x,
        meters: -grid.indexOf(x) * drafting.wheel,
        lateral: 0,
      })),
    }),
    road: { ...raceRoad(layout, laps, rider), trainer, easeOff },
  }
}

/** The NPCs in grid order: one of each style, then anyone left over until the field is full. */
function lineUp(fieldSize: number, random: () => number): RivalProfile[] {
  const shuffled = <T>(all: readonly T[]): T[] =>
    all
      .map((x) => ({ x, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ x }) => x)
  const first = shuffled(['attacker', 'engine', 'sitter'] as const).map(
    (style): RivalProfile => field[style][random() < 0.5 ? 0 : 1]!,
  )
  const extra = fieldSize - 1 - first.length
  if (extra <= 0) return first
  const others = Object.values(field)
    .flat()
    .filter((x) => !first.includes(x))
  return shuffled([...first, ...shuffled(others).slice(0, extra)])
}

/** `fieldSize` counts the rider, from `raceTuning.leastField` to `mostField`. */
export function createRace(
  raceMeters: number,
  seed: number,
  traits: FieldTraits = {},
  fieldSize: number = raceTuning.fieldSize,
  widthMeters = 0,
  lapMeters?: number,
  /** The level to start at, and about how long the Race takes. */
  {
    difficulty = difficultyTuning.initial,
    minutes = raceMeters / ftpSpeed / 60,
  }: { difficulty?: number; minutes?: number } = {},
): RaceState {
  const random = draws(seed)
  const level = clampDifficulty(difficulty)
  const strength = npcStrength(level, minutes)
  const twoWide = widthMeters >= twoFileWidth
  const racer = (profile: RivalProfile | null, row: number): Racer => ({
    id: profile?.id ?? 'dog',
    name: profile?.name ?? 'You',
    style: profile?.style ?? null,
    profile,
    meters: -(twoWide ? Math.floor(row / 2) : row) * drafting.wheel,
    ...(twoWide && { lateral: row % 2 === 0 ? fileOffset : -fileOffset }),
    speed: 0,
    effort: 0,
    draft: 0,
    wide: false,
    legs: 1,
    tired: false,
    move: { kind: 'sit', from: 0, least: 0, until: 0, effort: 0.92 },
    nextThink: row,
    frontSince: null,
    lastAttackEnd: -999,
    finishedAt: null,
    // Everyone's luck in the corners is their own.
    traps: startTraps((seed + Math.imul(row + 1, 0x9e3779b1)) >>> 0),
    late: 0,
    traits: traits[profile?.id ?? 'rider'] ?? standardRider,
    inBreakaway: false,
    headSince: null,
    workSince: null,
    turnAt: 0,
    pulls: [],
    deal: null,
    paired: false,
    apart: null,
    burst: null,
    attack: null,
    letGoUntil: 0,
    chase: null,
    chaseNews: null,
  })
  const npcs = lineUp(fieldSize, random.next).map((profile, i) =>
    racer({ ...profile, ftp: profile.ftp * strength }, i + 1),
  )
  const racers = [racer(null, 0), ...npcs]
  // The rider trades grid places with whoever drew the slot. A generator of its own leaves the Race's draws alone.
  const slot = Math.floor(draws(~seed).next() * fieldSize)
  const [dog, other] = [racers[0]!, racers[slot]!]
  racers[slot] = { ...other, meters: dog.meters, lateral: dog.lateral }
  racers[0] = { ...dog, meters: other.meters, lateral: other.lateral }
  return {
    t: 0,
    raceMeters,
    road: null,
    ...(twoWide && { widthMeters, lapMeters }),
    racers,
    cardsEnabled: true,
    hand: [],
    meter: 0,
    active: [],
    cardsPlayed: 0,
    seed: random.seed(),
    difficulty: level,
    levelSeconds: Array<number>(difficultyTuning.most + 1).fill(0),
    levelLocked: false,
  }
}

/** Changes whether the brake for a Speed Trap waits for the rider to ease off, from now on. */
export function setBrakeOnEase(r: RaceState, easeOff: boolean): RaceState {
  return r.road && r.road.easeOff !== easeOff ? { ...r, road: { ...r.road, easeOff } } : r
}

/** Changes how strong the NPCs are, from now on. Refused near the finish and after it. */
export function setDifficulty(r: RaceState, level: number): RaceState {
  if (!Number.isFinite(level) || r.levelLocked || raceOver(r)) return r
  const next = clampDifficulty(level)
  if (next === r.difficulty) return r
  // The Race's length is the same either way, so only the level's share changes.
  const change = npcStrength(next, 0) / npcStrength(r.difficulty, 0)
  return {
    ...r,
    difficulty: next,
    racers: r.racers.map((x) =>
      x.profile ? { ...x, profile: { ...x.profile, ftp: x.profile.ftp * change } } : x,
    ),
  }
}

/**
 * Whether the rider has little enough left to lock the level. Judged by how long the road behind took them against
 * race pace, so a climb or a descent still to come counts for what it is.
 */
function nearFinish(r: RaceState, dog: Racer, t: number): boolean {
  const worth = (meters: number) => (r.road ? paceSeconds(r.road, meters) : meters)
  const done = worth(dog.meters)
  return done > 0 && t * (worth(r.raceMeters) / done - 1) <= difficultyTuning.lockSeconds
}

export const dogOf = (r: RaceState): Racer => r.racers[0]!
export const activeCard = (r: RaceState, id: CardId): ActiveCard | undefined =>
  r.active.find((a) => a.id === id && r.t < a.until)
export const raceOver = (r: RaceState): boolean => dogOf(r).finishedAt !== null

/** Riders in race order: finishers by time, then everyone else by distance. */
export function standings(r: RaceState): Racer[] {
  return [...r.racers].sort((a, b) => {
    const at = a.finishedAt,
      bt = b.finishedAt
    if (at !== null && bt !== null) return at - bt
    if (at !== null || bt !== null) return at !== null ? -1 : 1
    return b.meters - a.meters
  })
}

/** Rides everyone else to the line, for their finish times. */
export function settleRace(r: RaceState): RaceState {
  const limit = r.t + 900
  while (r.t < limit && r.racers.some((x) => x.finishedAt === null)) r = stepRace(r, 0.1, 0)
  return r
}

/** A racer as the Speed Traps see it, or null on a Region track. */
export const trapRider = (r: RaceState, x: Racer): TrapRider | null =>
  r.road && {
    layout: r.road.layout,
    laps: r.road.laps,
    ftp: r.road.ftp,
    riderKg: r.road.riderKg,
    trainer: r.road.trainer && x.style === null,
    // Autopilot holds the watts, so its rider has no way to ease off.
    easeOff: r.road.easeOff && !activeCard(r, 'autopilot'),
    meters: x.meters,
    speed: x.speed,
    seconds: r.t,
    power: x.effort * r.road.ftp,
    cadence: x.cadence,
    traps: x.traps,
    corner: x.traits.corner,
    brakeSlope: x.traits.brakeSlope,
  }

export const placeOf = (r: RaceState, id: string): number =>
  standings(r).findIndex((x) => x.id === id) + 1

/** The rival ahead, or the closest one behind when nobody is. */
function toyTarget(r: RaceState): string {
  const dog = dogOf(r)
  const rivals = r.racers.slice(1).filter((x) => x.finishedAt === null)
  const ahead = rivals.filter((x) => x.meters > dog.meters).sort((a, b) => a.meters - b.meters)[0]
  return (ahead ?? rivals.sort((a, b) => b.meters - a.meters)[0])?.id ?? ''
}

/** Plays a card from the hand. A card that isn't held does nothing. */
export function playCard(r: RaceState, id: CardId): RaceState {
  if (!r.cardsEnabled || !r.hand.includes(id) || raceOver(r)) return r
  const played: ActiveCard = { id, until: r.t + card(id).seconds }
  if (id === 'squeaky-toy') played.target = toyTarget(r)
  if (id === 'autopilot') played.speed = dogOf(r).speed
  return {
    ...r,
    hand: r.hand.filter((h) => h !== id),
    cardsPlayed: r.cardsPlayed + 1,
    active: [...r.active.filter((a) => a.id !== id), played],
  }
}

type Around = {
  ahead: Racer | null
  gap: number
  behind: Racer | null
  gapBehind: number
  wheels: number
}

/** Who is around a rider. Someone in a Spill is off the line: no Draft, nothing to pass. Riders out in the wind don't count as a wheel until they are clear ahead. */
function around(racers: Racer[], self: Racer, lap?: number, anyFile = false): Around {
  let ahead: Racer | null = null
  let behind: Racer | null = null
  let gapAhead = Infinity
  let gapBehind = Infinity
  for (const x of racers) {
    if (x === self || x.finishedAt !== null || x.traps.spill || x.aside) continue
    if (!anyFile && !sharesFile(self, x)) continue
    const gap = roadGap(self.meters, x.meters, lap)
    if (gap > 0 || (gap === 0 && racers.indexOf(x) < racers.indexOf(self))) {
      if ((x.wide || self.wide) && gap < drafting.wheel * 0.6) continue
      if (x.move.kind === 'swap' && x.wide && x.lateral === undefined) continue
      // A lapped rider is only a wheel to use or get by, not someone to race for the front.
      if (x.meters < self.meters && gap > drafting.reach) continue
      if (gap < gapAhead) {
        ahead = x
        gapAhead = gap
      }
    } else if (-gap < gapBehind) {
      behind = x
      gapBehind = -gap
    }
  }
  const secondWheel =
    ahead &&
    racers.some((x) => {
      if (x === ahead || x === self || x.wide || x.traps.spill || x.aside) return false
      if (!sharesFile(self, x)) return false
      const gap = roadGap(ahead.meters, x.meters, lap)
      return gap > 0 && gap < drafting.wheel * 1.6
    })
  return { ahead, gap: gapAhead, behind, gapBehind, wheels: ahead ? (secondWheel ? 2 : 1) : 0 }
}

/** Where a rider's group stands: whether it leads the Race with someone left behind. */
function groupOf(racers: Racer[], self: Racer): { clear: boolean; dropped: number } {
  const groups = roadGroups(racers)
  const i = groups.findIndex((g) => g.includes(self))
  if (i < 0) return { clear: false, dropped: 0 }
  return {
    clear: i === 0 && groups.length > 1,
    dropped: groups.slice(i + 1).flat().length,
  }
}

function stoppedDog(ahead: Racer | null): boolean {
  return ahead?.style === null && ahead.effort <= 0 && ahead.speed < raceTuning.stoppedSpeed
}

/** Whether the Dog is barely moving on its own watts, rather than held up by the pack. */
function stalled(r: RaceState, x: Racer, effort: number): boolean {
  if (x.style !== null || r.t < raceTuning.startGrace || x.speed >= raceTuning.stoppedSpeed)
    return false
  if (effort <= 0) return true
  const pace = r.road
    ? steadySpeed(r.road, effort, routeSlope(r.road.layout, x.meters), x.traits.drag)
    : speedAt(effort, x.traits.drag)
  return pace < raceTuning.stoppedSpeed
}

type RoadStep = {
  r: RaceState
  road: RaceRoad
  x: Racer
  t: number
  dt: number
  near: Around
  /** Share of FTP this rider means to ride at, and whether it is happy behind the wheel ahead. */
  want: number
  cadence?: number
  follow: boolean
  saving: number
  move: Move
  /** At the head of a chase, where swinging off starts. */
  chaseHead: boolean
  random: ReturnType<typeof draws>
  file?: FileStep
}

/**
 * One rider's step on a Route. Speed comes from watts, mass and slope, as on a Route Ride. A Speed Trap
 * taken too fast ends in a Spill, for the rider and the NPCs alike.
 */
function stepOnRoad({
  r,
  road,
  x,
  t,
  dt,
  near,
  want,
  cadence,
  follow,
  saving,
  move,
  chaseHead,
  random,
  file,
}: RoadStep) {
  const isDog = x.style === null
  const slope = routeSlope(road.layout, x.meters)
  const me = trapRider(r, x)!

  const scale = travelScale(road.layout)
  const enter = (speed: number, taken: TrapState) => {
    const meters = x.meters + speed * scale * dt
    const finishedAt =
      meters >= r.raceMeters
        ? r.t + (r.raceMeters - x.meters) / (Math.max(speed, 0.01) * scale)
        : null
    const { traps } = judgeTraps({ ...me, traps: taken, speed, meters, seconds: t })
    const late =
      traps.next !== x.traps.next && x.profile
        ? lateBrake(x.profile.aggression, random.next)
        : x.late
    return { speed, meters, finishedAt, traps, late }
  }
  // Down or sliding: watts do nothing, and NPCs rest.
  const effort = isDog ? want : 0
  const fall = tumble({ ...me, power: effort * road.ftp, cadence }, dt)
  if (fall) {
    const previous = x.traps.spill
    const traps =
      previous && !fall.traps.spill && file && !file.canRejoin(fall.speed)
        ? { ...fall.traps, spill: { ...previous, age: previous.age + dt, repair: 0 } }
        : fall.traps
    return { ...enter(fall.speed, traps), effort, draft: 0, wide: false }
  }

  const trap = upcoming(me)
  const ahead = near.ahead
  const own = x.traits.drag
  const drag = own * (1 - saving)

  const since = x.traps.brakingSince
  // Out of a corner NPCs push to get back up to speed, sprinting if they are racing hard.
  const exit = !isDog && since === null ? lastCornerExit(me) : undefined
  const past = exit === undefined ? -1 : x.meters - exit
  if (
    past >= 0 &&
    past <= tactics.cornerRun &&
    x.speed < tactics.upToSpeed * steadySpeed(road, want, slope, drag)
  ) {
    const kick = sprintsOut(move.kind) ? tactics.cornerSprint : tactics.cornerKick
    want = Math.max(want, Math.min(kick, x.tired ? tactics.tiredCap : kick) * x.profile!.ftp)
  }

  // NPCs ease off for a corner like a person does, some of them late, and then hold its target speed.
  if (!isDog && trap && since !== null) {
    const target = trap.targetKmh / 3.6
    if (t - since < x.late) want = Math.max(want, 0.8)
    else want = x.speed > target ? 0 : Math.min(want, effortToGain(road, target, 0, slope, drag))
  }

  // Cards change what the watts are worth here, so a hill is still a hill. Air drag grows with speed cubed.
  let counted = want
  if (isDog && activeCard(r, 'rocket-bone') && want > 1)
    counted = Math.min(want, cardTuning.rocketLimit) * 2 - 1
  if (isDog && activeCard(r, 'autopilot')) counted = want / cardTuning.autopilotLoad
  if (isDog && activeCard(r, 'aero')) counted *= cardTuning.aeroSpeed ** 3
  if (activeCard(r, 'squeaky-toy')?.target === x.id) counted *= cardTuning.toySlow ** 3

  const close = ahead !== null && near.gap < drafting.wheel * 1.6
  const beside = r.racers.some(
    (o) =>
      o !== x &&
      o.finishedAt === null &&
      !o.traps.spill &&
      Math.abs(o.meters - x.meters) < drafting.wheel * 0.6,
  )
  // Use steady speed after a corner, where moving riders are still getting back up to pace.
  const outpaces = (wheel: Racer) => {
    const stopped = stoppedDog(wheel)
    if (!stopped && !isDog && wheel.traps.brakingSince !== null) return false
    const paceAhead = stopped
      ? wheel.speed
      : steadySpeed(road, wheel.effort, slope, wheel.traits.drag * (1 - wheel.draft))
    return steadySpeed(road, counted, slope, own) > paceAhead * (x.wide ? 1 : raceTuning.passMargin)
  }
  const faster = close && outpaces(ahead)
  const swapping =
    move.kind === 'swap' && (chaseHead || ahead === null || (!!file && x.wide)) && !isDog
  const line = file?.choose(
    r.t > 0 && !follow && faster,
    (wheel) => !follow && outpaces(wheel),
    swapping,
  )
  const changedFiles = line !== (x.file ?? x.lateral)
  const wide =
    line !== undefined
      ? outsideFile(line)
      : swapping ||
        (x.move.kind === 'swap' && move.kind === 'swap' && beside) ||
        (!follow && faster) ||
        (x.wide && beside)

  const left = wide || changedFiles ? own : drag
  let used = want
  let free = Math.max(0, x.speed + pull(road, x.speed, counted, slope, left) * dt)
  if (!wide && !changedFiles && ahead && near.gap < drafting.wheel * 4) {
    // Only bigger fields make a line long enough to concertina, so four ride as they always have.
    const corner =
      r.racers.length > raceTuning.leastField &&
      x.meters > raceTuning.cornerWheel.clear &&
      trap &&
      trap.brakeMeters - x.meters < raceTuning.cornerWheel.from
        ? trap.targetKmh / 3.6
        : undefined
    const onWheel = wheelSpeed(x.speed, ahead.speed, near.gap, corner, scale)
    if (onWheel < free) {
      free =
        onWheel < x.speed
          ? x.speed + (onWheel - x.speed) * Math.min(1, dt / raceTuning.brake)
          : onWheel
      // Soft-pedaling on the wheel: an NPC only spends what the draft needs.
      if (!isDog)
        used = Math.min(want, effortToGain(road, x.speed, (free - x.speed) / dt, slope, left))
    }
  }
  const speed = Math.min(
    routeTuning.maxKmh / 3.6,
    brakedSpeed({ ...me, power: used * road.ftp }, free, slope, dt),
  )
  const limited = line === undefined ? speed : file!.limit(line, speed)
  const pace = line && trap ? speedBeforeBraking(me, trap, limited, dt) : limited
  return {
    ...enter(pace, x.traps),
    effort: used,
    draft: wide || changedFiles ? 0 : saving,
    wide,
    ...(line !== undefined && {
      file: line,
      lateral: cross(x.lateral!, line, dt),
      aside: file!.aside(line),
    }),
  }
}

/**
 * The speed that holds or regains the wheel ahead. `corner` is the target of the corner being braked for. `scale` is
 * how many track meters a ridden meter covers.
 */
function wheelSpeed(own: number, ahead: number, gap: number, corner?: number, scale = 1) {
  const { floor, gain, anticipate, room, open, rolling } = raceTuning.cornerWheel
  if (corner === undefined) return Math.max(0, ahead + ((gap - drafting.wheel) * 0.6) / scale)
  const early = gap - Math.max(0, own - ahead) * scale * anticipate
  // A wheel that has all but stopped gets no floor: matching it would leave no room, and riders end up inside it.
  const least =
    ahead < rolling ? 0 : Math.min(ahead, corner * floor) - (Math.max(0, room - gap) * open) / scale
  return Math.max(0, least, ahead + ((early - drafting.wheel) * gain) / scale)
}

/** Debit the power the rival actually used, including any savings from sitting in the draft. */
function rivalLegs(x: Racer, effort: number, dt: number) {
  if (!x.profile) return { legs: x.legs, tired: false }
  const legs = tire(x.legs, effort / x.profile.ftp, dt, x.profile.durability)
  return { legs, tired: x.tired ? legs < legTuning.recovered : legs <= 0 }
}

/** What the road shows of each rider, for spotting an Attack. */
function sense(r: RaceState): Sense {
  const road = r.road
  if (!road) return { pace: (x) => x.speed, cornering: () => false }
  return {
    pace: (x) => x.speed * flatPace(road, x.meters),
    cornering: (x) => {
      if (x.traps.brakingSince !== null) return true
      const exit = lastCornerExit(trapRider(r, x)!)
      return exit !== undefined && x.meters >= exit && x.meters - exit <= tactics.cornerRun
    },
  }
}

/** Moves the Race on; finished riders coast. `effort` is the rider's measured power as a share of FTP. */
export function stepRace(r: RaceState, dt: number, effort: number, cadence?: number): RaceState {
  const slopeAt = (x: Racer) => (r.road ? routeSlope(r.road.layout, x.meters) : 0)
  const random = draws(r.seed)
  r = { ...r, racers: markChase(markBreakaway(r.racers, r.t, slopeAt), r.t, random.next) }
  const marked = markAttacks(r.racers, r.t, sense(r), random.next)
  r = { ...r, racers: answerAttacks(marked, r.t, random.next) }
  const t = r.t + dt
  const aero = activeCard(r, 'aero'),
    slip = activeCard(r, 'slipstream'),
    rocket = activeCard(r, 'rocket-bone')
  const toy = activeCard(r, 'squeaky-toy'),
    autopilot = activeCard(r, 'autopilot')

  const route = r.road?.layout
  const lap =
    r.widthMeters === undefined ? undefined : route?.loop ? route.lengthMeters : r.lapMeters
  const scale = travelScale(route)
  const groups = roadGroups(r.racers)
  const ride = (x: Racer, file?: FileStep): Racer => {
    const near = around(r.racers, x, lap)
    const isDog = x.style === null

    if (x.finishedAt !== null) {
      const road = trapRider(r, x)
      const fall = road && tumble({ ...road, trainer: false, power: 0 }, dt)
      if (fall)
        return { ...x, ...fall, meters: x.meters + fall.speed * scale * dt, draft: 0, wide: false }
      const roll = r.road ? Math.min(x.speed, 5) : speedAt(0.4)
      const speed = x.speed + (roll - x.speed) * Math.min(1, dt / raceTuning.coast)
      return { ...x, speed, meters: x.meters + speed * scale * dt, draft: 0, wide: false }
    }

    const reach = drafting.reach * (isDog && slip ? cardTuning.slipstreamReach : 1)
    let saving = x.wide || !near.ahead ? 0 : draftSaving(near.gap, near.wheels, reach, x.traits)
    if (isDog && slip)
      saving = Math.min(cardTuning.mostSaving, saving * cardTuning.slipstreamSaving)
    if (near.ahead && x.lateral !== undefined && Math.abs(near.ahead.lateral! - x.lateral) >= 1)
      saving = 0
    if (near.ahead) saving *= near.ahead.traits.wake
    if (near.ahead?.id === 'dog' && aero) saving *= cardTuning.aeroWake
    const own = x.traits.drag
    const drag = own * (1 - saving)

    // What this rider wants to do.
    const road = r.road
    const turning = road !== null && (x.traps.brakingSince !== null || !!x.traps.spill)
    // Out in the passing line, the front is ahead of the whole pack, not just of that line. A partner
    // coming past has to keep sight of the wheel it is passing, or it gives up and drops back.
    const wholePack =
      x.wide || x.move.kind === 'break' || x.move.kind === 'work' || x.move.kind === 'cover'
    const group = groups.find((g) => g.includes(x)) ?? []
    const chasing = chasingRole(x, group, r.raceMeters - x.meters, r.t)
    // One that has given up alone heads no group: whoever is up the road, in any file, is ahead of it.
    const offAlone = chasing === 'off' && group.length < 2
    const seen = file && (wholePack || offAlone) ? around(r.racers, x, lap, true) : near
    // In a chase the head of the group is on the front, however far up the road the breakaway is.
    const heads = chasing !== null && !offAlone
    const chaseHead = heads && x === group[0]
    const atHead = heads ? chaseHead : seen.ahead === null
    const frontSince = atHead ? (x.frontSince ?? r.t) : null
    let { move, nextThink, lastAttackEnd, pulls, deal } = x
    let want = effort,
      follow = false
    const dropping = () =>
      !!file && !isDog && move.kind === 'swap' && (x.wide || chaseHead || near.ahead === null)
    const riderOnWheel = () => near.gapBehind < drafting.wheel * 1.6 && near.behind!.style === null
    // Sitting on at the head of a chase it eases off too, and the rider may be on its wheel.
    const idling = () =>
      !!file && !isDog && chasing === 'sit' && chaseHead && move.kind === 'sit' && riderOnWheel()
    if (x.profile) {
      const partners = partnersOf(r.racers, x)
      // A head that isn't working has no turn to finish, so a chaser comes past it at once.
      const idle = chasing !== null && seen.ahead === group[0] && seen.ahead?.workSince === null
      const headSince = seen.ahead?.headSince ?? null
      // One that has given up races only for the places behind, so its head is on the front.
      const clearRoad = !seen.ahead || (chasing === 'off' && atHead)
      const target = move.kind === 'cover' ? r.racers.find((o) => o.id === move.target) : undefined
      // Someone else going after the same attacker is as good a wheel as the attacker's.
      const onWheel =
        !!target &&
        (seen.ahead === target ||
          (seen.ahead?.move.kind === 'cover' && seen.ahead.move.target === move.target))
      const flat: View = {
        t: r.t,
        meters: x.meters,
        left: r.raceMeters - x.meters,
        raceMeters: r.raceMeters,
        legs: x.legs,
        tired: x.tired,
        gapAhead: clearRoad ? null : seen.gap,
        speedAhead: clearRoad ? 0 : seen.ahead!.speed,
        gapBehind: seen.behind ? seen.gapBehind : null,
        frontSeconds: frontSince === null ? 0 : r.t - frontSince,
        speed: x.speed,
        lastAttackEnd,
        ...groupOf(r.racers, x),
        partners: partners.length,
        breakaway: x.inBreakaway,
        leaderSeconds: idle ? Infinity : headSince === null ? 0 : r.t - headSince,
        freeloaded: freeloaded(x, partners, unansweredFor(x.profile.style), r.t),
        letGo: r.t < x.letGoUntil,
        target: target ? { onWheel, speed: target.speed } : null,
        chasing,
        atHead,
      }
      const view = road ? flatView(road, flat) : flat
      // A move that has done its job ends early: the chaser is back on, the swapped rider is at the back,
      // or there is no longer an Attack to cover. A chase also ends when its rider declines to go with one.
      const done =
        (move.inChase && chasing !== 'work') ||
        (move.kind === 'chase' && (chasing === 'sit' || chasing === 'off')) ||
        (move.kind === 'pull' && chasing === 'sit') ||
        (move.kind === 'chase' && (seen.gap < drafting.wheel + 1.5 || r.t < x.letGoUntil)) ||
        (move.kind === 'swap' &&
          near.gapBehind > drafting.wheel * 1.2 &&
          near.ahead !== null &&
          !chaseHead &&
          r.t > move.from + 2) ||
        (move.kind === 'cover' &&
          (!target ||
            !attacking(target) ||
            x.legs <= tactics.breakLegs ||
            x.tired ||
            target.meters - x.meters > tactics.giveUpGap))
      if (done) {
        move = { ...move, kind: 'sit', inChase: false, effort: 0.92, least: r.t, until: r.t }
        nextThink = Math.max(nextThink, r.t + 1)
      } else if (!turning && (r.t >= nextThink || r.t >= move.until)) {
        const next = chooseMove(x.profile, view, move, random.next)
        if (
          next.kind !== move.kind &&
          (move.kind === 'attack' || move.kind === 'surge' || move.kind === 'break')
        )
          lastAttackEnd = r.t
        if (partners.length > 0) {
          if (next.kind === 'swap' && (next.inBreak || next.inChase) && move.kind !== 'swap')
            pulls = [...pulls, r.t].slice(-3)
          // The end of a partnership is not an attack to recover from.
          if (move.inBreak && !next.inBreak && view.left <= tactics.truce) lastAttackEnd = -999
        }
        move = next
        if (partners.length > 0 && x.inBreakaway && view.meters >= tactics.neutralMeters)
          deal = nextDeal(deal, !!move.inBreak, view.freeloaded, r.t)
        nextThink =
          r.t +
          raceTuning.thinkLeast +
          random.next() * (raceTuning.thinkMost - raceTuning.thinkLeast)
      }
      const ridden = rideMove(x.profile, view, move, drag)
      want = ridden.effort
      follow = ridden.follow && !stoppedDog(near.ahead)
      // Nobody eases off in front of a rider who can't get by, or holds back the Dog pushing on their
      // wheel: they ride on at its effort, as hard as a turn taken past a partner, until there is room.
      if ((dropping() || idling()) && !file!.canDrop()) {
        const pushed = riderOnWheel() && !x.tired ? near.behind!.effort : 0
        want = Math.max(
          want,
          x.profile.ftp * tactics.racePace,
          Math.min(pushed, x.profile.ftp * tactics.pullThrough),
        )
      }
    }

    if (road) {
      const rpm = isDog ? cadence : undefined
      const ridden = stepOnRoad({
        r,
        road,
        x,
        t,
        dt,
        near,
        want,
        cadence: rpm,
        follow,
        saving,
        move,
        chaseHead,
        random,
        file,
      })
      return {
        ...x,
        ...ridden,
        cadence: rpm,
        ...rivalLegs(x, ridden.effort, dt),
        move,
        nextThink,
        frontSince,
        lastAttackEnd,
        pulls,
        deal,
      }
    }

    // What the legs and cards make of it.
    const counted =
      isDog && rocket && want > 1 ? Math.min(want, cardTuning.rocketLimit) * 2 - 1 : want
    const factor =
      isDog && aero ? cardTuning.aeroSpeed : toy?.target === x.id ? cardTuning.toySlow : 1
    const pace = (d: number) =>
      isDog && autopilot ? autopilot.speed! : speedAt(counted, d) * factor
    const alone = pace(own)

    // Sit on the wheel, or swing out and pass. Passing happens in the wind, so it has to be worth it alone.
    const close = near.ahead !== null && near.gap < drafting.wheel * 1.6
    const outpaces = (wheel: Racer) => alone > wheel.speed * (x.wide ? 1 : raceTuning.passMargin)
    const faster = near.ahead !== null && outpaces(near.ahead)
    const beside = r.racers.some(
      (o) =>
        o !== x && o.finishedAt === null && Math.abs(o.meters - x.meters) < drafting.wheel * 0.6,
    )
    const swapping = move.kind === 'swap' && x.style !== null && frontSince !== null
    const line = file?.choose(
      r.t > 0 && !follow && close && faster,
      (wheel) => !follow && outpaces(wheel),
      dropping(),
    )
    const changedFiles = line !== (x.file ?? x.lateral)
    const wide =
      line !== undefined
        ? outsideFile(line)
        : swapping ||
          (x.move.kind === 'swap' && move.kind === 'swap' && beside) ||
          (!follow && close && faster) ||
          (x.wide && beside)

    let goal = wide || changedFiles ? alone : pace(drag)
    let settle: number = goal > x.speed ? raceTuning.accelerate : raceTuning.coast
    let used = want
    if (!wide && !changedFiles && near.ahead && near.gap < drafting.wheel * 4) {
      const onWheel = wheelSpeed(x.speed, near.ahead.speed, near.gap)
      if (onWheel < goal) {
        // Soft-pedaling on the wheel: an NPC only spends what the draft needs.
        if (x.style) used = Math.min(want, effortFor(onWheel / factor, drag))
        goal = onWheel
        settle = goal < x.speed ? raceTuning.brake : Math.min(settle, 1.2)
      }
    }
    const free = x.speed + (goal - x.speed) * Math.min(1, dt / settle)
    const speed = line === undefined ? free : file!.limit(line, free)
    const meters = x.meters + speed * dt
    const finishedAt =
      meters >= r.raceMeters ? r.t + (r.raceMeters - x.meters) / Math.max(speed, 0.01) : null
    return {
      ...x,
      meters,
      speed,
      effort: used,
      draft: file && (wide || changedFiles) ? 0 : saving,
      wide,
      ...(line !== undefined && {
        file: line,
        lateral: cross(x.lateral!, line, dt),
        aside: file!.aside(line),
      }),
      ...rivalLegs(x, used, dt),
      move,
      nextThink,
      frontSince,
      lastAttackEnd,
      pulls,
      deal,
      finishedAt,
    }
  }
  const racers =
    r.widthMeters !== undefined
      ? fileSteps(
          r.racers,
          route,
          r.widthMeters,
          r.raceMeters,
          dt,
          (x) => {
            const rider = trapRider(r, x)
            const trap = rider && upcoming(rider)
            if (!rider || !trap) return Infinity
            if (x.traps.brakingSince !== null) return x.meters
            return x.speed * 3.6 > trap.targetKmh ? brakePoint(rider, trap) : Infinity
          },
          lap,
          (x) => stalled(r, x, effort),
          scale,
        )(ride)
      : r.racers.map((x) => ride(x))
  const dog = racers[0]!
  const chasers = roadGroups(racers).find((g) => g.includes(dog)) ?? []
  racers[0] = { ...dog, chaseNews: chaseNews(dog, chasers, r.raceMeters - dog.meters, t) }

  const earned =
    !r.cardsEnabled || autopilot || raceOver(r)
      ? { hand: r.hand, meter: r.meter }
      : earn(r, effort, dt, random.next, dogOf(r).traits.cardSeconds)
  const racing = !raceOver(r)
  return {
    ...r,
    t,
    racers,
    levelSeconds: racing
      ? r.levelSeconds.map((s, level) => (level === r.difficulty ? s + dt : s))
      : r.levelSeconds,
    levelLocked: r.levelLocked || nearFinish(r, racers[0]!, t),
    ...earned,
    active: r.active.filter((a) => t < a.until),
    seed: random.seed(),
  }
}
