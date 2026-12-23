// A Race: the rider and a field of NPCs over a set distance. Pure and seeded, so the same inputs give the same Race.
// There is no Plan here (ADR 0008), so drafting and cards may ease the load.
import { card, cardTuning, earn, type CardId } from './cards'
import { clampDifficulty, difficultyTuning, npcStrength } from './difficulty'
import type { RouteLayout } from '../race/routes'
import { rideMeters, routeSlope, routeTuning } from '../route/routeSim'
import {
  brakedSpeed,
  judgeTraps,
  lastCornerExit,
  startTraps,
  tumble,
  upcoming,
  type TrapRider,
  type TrapState,
} from '../route/speedTraps'
import { drafting, draftSaving, effortFor, ftpSpeed, speedAt } from './physics'
import {
  effortToGain,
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
}

export type ActiveCard = { id: CardId; until: number; target?: string; speed?: number }

export type RaceState = {
  t: number
  raceMeters: number
  /** The Route being raced, or null on a Region track, which is flat and has no Speed Traps. */
  road: RaceRoad | null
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
  /** Passing needs a rider to be this much faster alone than the wheel ahead. */
  passMargin: 1.012,
  /** Below this speed (m/s), an unpowered Dog is too slow for rivals to follow. */
  stoppedSpeed: 1,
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
  difficulty: number = difficultyTuning.initial,
): RaceState => ({
  ...createRace(
    rideMeters({ layout, laps }),
    seed,
    traits,
    fieldSize,
    difficulty,
    (laps * lapSeconds({ layout, ...rider })) / 60,
  ),
  road: { ...raceRoad(layout, laps, rider), trainer, easeOff },
})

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
  difficulty: number = difficultyTuning.initial,
  /** About how long the Race takes. */
  minutes: number = raceMeters / ftpSpeed / 60,
): RaceState {
  const random = draws(seed)
  const level = clampDifficulty(difficulty)
  const strength = npcStrength(level, minutes)
  const racer = (profile: RivalProfile | null, row: number): Racer => ({
    id: profile?.id ?? 'dog',
    name: profile?.name ?? 'You',
    style: profile?.style ?? null,
    profile,
    meters: -row * drafting.wheel,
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
  })
  const npcs = lineUp(fieldSize, random.next).map((profile, i) =>
    racer({ ...profile, ftp: profile.ftp * strength }, i + 1),
  )
  return {
    t: 0,
    raceMeters,
    road: null,
    racers: [racer(null, 0), ...npcs],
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
function around(racers: Racer[], self: Racer): Around {
  let ahead: Racer | null = null,
    behind: Racer | null = null
  for (const x of racers) {
    if (x === self || x.finishedAt !== null || x.traps.spill) continue
    const gap = x.meters - self.meters
    if (gap > 0 || (gap === 0 && racers.indexOf(x) < racers.indexOf(self))) {
      if ((x.wide || self.wide) && gap < drafting.wheel * 0.6) continue
      if (x.move.kind === 'swap' && x.wide) continue
      if (!ahead || x.meters < ahead.meters) ahead = x
    } else if (!behind || x.meters > behind.meters) behind = x
  }
  const wheels = ahead
    ? 1 +
      (racers.some(
        (x) =>
          x !== ahead &&
          x !== self &&
          !x.wide &&
          !x.traps.spill &&
          x.meters > ahead!.meters &&
          x.meters - ahead!.meters < drafting.wheel * 1.6,
      )
        ? 1
        : 0)
    : 0
  return {
    ahead,
    gap: ahead ? ahead.meters - self.meters : Infinity,
    behind,
    gapBehind: behind ? self.meters - behind.meters : Infinity,
    wheels,
  }
}

/** Where a rider's group stands: whether it leads the Race with someone left behind, and who in it is breaking away. */
function groupOf(
  racers: Racer[],
  self: Racer,
): { clear: boolean; company: boolean; dropped: number } {
  const road = racers
    .filter((x) => x.finishedAt === null && !x.traps.spill)
    .sort((a, b) => b.meters - a.meters)
  let start = 0
  for (let i = 1; i <= road.length; i++) {
    if (i < road.length && road[i - 1]!.meters - road[i]!.meters <= drafting.reach) continue
    const group = road.slice(start, i)
    if (group.includes(self))
      return {
        clear: start === 0 && i < road.length,
        company: group.some((x) => x !== self && x.move.inBreak),
        dropped: road.length - i,
      }
    start = i
  }
  return { clear: false, company: false, dropped: 0 }
}

function stoppedDog(ahead: Racer | null): boolean {
  return ahead?.style === null && ahead.effort <= 0 && ahead.speed < raceTuning.stoppedSpeed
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
  random: ReturnType<typeof draws>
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
  random,
}: RoadStep) {
  const isDog = x.style === null
  const slope = routeSlope(road.layout, x.meters)
  const me = trapRider(r, x)!

  const enter = (speed: number, taken: TrapState) => {
    const meters = x.meters + speed * dt
    const finishedAt =
      meters >= r.raceMeters ? r.t + (r.raceMeters - x.meters) / Math.max(speed, 0.01) : null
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
  if (fall) return { ...enter(fall.speed, fall.traps), effort, draft: 0, wide: false }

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
  let faster = false
  if (close) {
    const stopped = stoppedDog(ahead)
    if (stopped || isDog || ahead.traps.brakingSince === null) {
      const paceAhead = stopped
        ? ahead.speed
        : steadySpeed(road, ahead.effort, slope, ahead.traits.drag * (1 - ahead.draft))
      faster =
        steadySpeed(road, counted, slope, own) > paceAhead * (x.wide ? 1 : raceTuning.passMargin)
    }
  }
  const swapping = move.kind === 'swap' && ahead === null && !isDog
  const wide =
    swapping ||
    (x.move.kind === 'swap' && move.kind === 'swap' && beside) ||
    (!follow && faster) ||
    (x.wide && beside)

  const left = wide ? own : drag
  let used = want
  let free = Math.max(0, x.speed + pull(road, x.speed, counted, slope, left) * dt)
  if (!wide && ahead && near.gap < drafting.wheel * 4) {
    const onWheel = Math.max(0, ahead.speed + (near.gap - drafting.wheel) * 0.6)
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
  return { ...enter(speed, x.traps), effort: used, draft: wide ? 0 : saving, wide }
}

/** Debit the power the rival actually used, including any savings from sitting in the draft. */
function rivalLegs(x: Racer, effort: number, dt: number) {
  if (!x.profile) return { legs: x.legs, tired: false }
  const legs = tire(x.legs, effort / x.profile.ftp, dt, x.profile.durability)
  return { legs, tired: x.tired ? legs < legTuning.recovered : legs <= 0 }
}

/** Moves the Race on; finished riders coast. `effort` is the rider's measured power as a share of FTP. */
export function stepRace(r: RaceState, dt: number, effort: number, cadence?: number): RaceState {
  const random = draws(r.seed)
  const t = r.t + dt
  const aero = activeCard(r, 'aero'),
    slip = activeCard(r, 'slipstream'),
    rocket = activeCard(r, 'rocket-bone')
  const toy = activeCard(r, 'squeaky-toy'),
    autopilot = activeCard(r, 'autopilot')

  const racers = r.racers.map((x): Racer => {
    const near = around(r.racers, x)
    const isDog = x.style === null

    if (x.finishedAt !== null) {
      const road = trapRider(r, x)
      const fall = road && tumble({ ...road, trainer: false, power: 0 }, dt)
      if (fall) return { ...x, ...fall, meters: x.meters + fall.speed * dt, draft: 0, wide: false }
      const roll = r.road ? Math.min(x.speed, 5) : speedAt(0.4)
      const speed = x.speed + (roll - x.speed) * Math.min(1, dt / raceTuning.coast)
      return { ...x, speed, meters: x.meters + speed * dt, draft: 0, wide: false }
    }

    const reach = drafting.reach * (isDog && slip ? cardTuning.slipstreamReach : 1)
    let saving = x.wide || !near.ahead ? 0 : draftSaving(near.gap, near.wheels, reach, x.traits)
    if (isDog && slip)
      saving = Math.min(cardTuning.mostSaving, saving * cardTuning.slipstreamSaving)
    if (near.ahead) saving *= near.ahead.traits.wake
    if (near.ahead?.id === 'dog' && aero) saving *= cardTuning.aeroWake
    const own = x.traits.drag
    const drag = own * (1 - saving)

    // What this rider wants to do.
    const road = r.road
    const turning = road !== null && (x.traps.brakingSince !== null || !!x.traps.spill)
    const frontSince = near.ahead === null ? (x.frontSince ?? r.t) : null
    let { move, nextThink, lastAttackEnd } = x
    let want = effort,
      follow = false
    if (x.profile) {
      const seen: View = {
        t: r.t,
        meters: x.meters,
        left: r.raceMeters - x.meters,
        raceMeters: r.raceMeters,
        legs: x.legs,
        tired: x.tired,
        gapAhead: near.ahead ? near.gap : null,
        speedAhead: near.ahead?.speed ?? 0,
        gapBehind: near.behind ? near.gapBehind : null,
        frontSeconds: frontSince === null ? 0 : r.t - frontSince,
        speed: x.speed,
        lastAttackEnd,
        ...groupOf(r.racers, x),
      }
      const view = road ? flatView(road, seen) : seen
      // A move that has done its job ends early: the chaser is back on, or the swapped rider is at the back.
      const done =
        (move.kind === 'chase' && near.gap < drafting.wheel + 1.5) ||
        (move.kind === 'swap' &&
          near.gapBehind > drafting.wheel * 1.2 &&
          near.ahead !== null &&
          r.t > move.from + 2)
      if (done) {
        move = { ...move, kind: 'sit', effort: 0.92, least: r.t, until: r.t }
        nextThink = Math.max(nextThink, r.t + 1)
      } else if (!turning && (r.t >= nextThink || r.t >= move.until)) {
        const next = chooseMove(x.profile, view, move, random.next)
        if (
          next.kind !== move.kind &&
          (move.kind === 'attack' || move.kind === 'surge' || move.kind === 'break')
        )
          lastAttackEnd = r.t
        move = next
        nextThink =
          r.t +
          raceTuning.thinkLeast +
          random.next() * (raceTuning.thinkMost - raceTuning.thinkLeast)
      }
      const ridden = rideMove(x.profile, view, move, drag)
      want = ridden.effort
      follow = ridden.follow && !stoppedDog(near.ahead)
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
        random,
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
    const faster =
      near.ahead !== null && alone > near.ahead.speed * (x.wide ? 1 : raceTuning.passMargin)
    const beside = r.racers.some(
      (o) =>
        o !== x && o.finishedAt === null && Math.abs(o.meters - x.meters) < drafting.wheel * 0.6,
    )
    const swapping = move.kind === 'swap' && x.style !== null && frontSince !== null
    const wide =
      swapping ||
      (x.move.kind === 'swap' && move.kind === 'swap' && beside) ||
      (!follow && close && faster) ||
      (x.wide && beside)

    let goal = wide ? alone : pace(drag)
    let settle: number = goal > x.speed ? raceTuning.accelerate : raceTuning.coast
    let used = want
    if (!wide && near.ahead && near.gap < drafting.wheel * 4) {
      const onWheel = Math.max(0, near.ahead.speed + (near.gap - drafting.wheel) * 0.6)
      if (onWheel < goal) {
        // Soft-pedaling on the wheel: an NPC only spends what the draft needs.
        if (x.style) used = Math.min(want, effortFor(onWheel / factor, drag))
        goal = onWheel
        settle = goal < x.speed ? raceTuning.brake : Math.min(settle, 1.2)
      }
    }
    const speed = x.speed + (goal - x.speed) * Math.min(1, dt / settle)
    const meters = x.meters + speed * dt
    const finishedAt =
      meters >= r.raceMeters ? r.t + (r.raceMeters - x.meters) / Math.max(speed, 0.01) : null
    return {
      ...x,
      meters,
      speed,
      effort: used,
      draft: saving,
      wide,
      ...rivalLegs(x, used, dt),
      move,
      nextThink,
      frontSince,
      lastAttackEnd,
      finishedAt,
    }
  })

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
