// A Race: the rider and three NPCs over a set distance. Pure and seeded, so the same inputs give the same Race.
// There is no Plan here (ADR 0008), so drafting and cards may ease the load.
import { card, cardTuning, earn, type CardId } from './cards'
import type { RouteLayout } from '../race/routes'
import { rideMeters, routeSlope, routeTuning } from '../route/routeSim'
import {
  brakedSpeed,
  judgeTraps,
  penaltySeconds,
  startTraps,
  upcoming,
  type TrapRider,
  type TrapState,
} from '../route/speedTraps'
import { drafting, draftSaving, effortFor, speedAt } from './physics'
import {
  effortToGain,
  flatView,
  lateBrake,
  pull,
  raceRoad,
  steadySpeed,
  type RaceRoad,
} from './routeRace'
import {
  chooseMove,
  rideMove,
  styles,
  tire,
  legTuning,
  type Move,
  type Style,
  type View,
} from './tactics'
import { standardRider, type RaceTraits } from './traits'

/** What everyone's gear is worth. Anyone left out rides as a `standardRider`. */
export type FieldTraits = { rider?: RaceTraits } & Partial<Record<Style, RaceTraits>>

export type Racer = {
  id: string
  name: string
  /** null for the rider's Dog. */
  style: Style | null
  meters: number
  speed: number
  /** Share of the rider's FTP being ridden. */
  effort: number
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
  /** Race time at the finish line, before any Time Penalty. */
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
  hand: CardId[]
  meter: number
  active: ActiveCard[]
  cardsPlayed: number
  seed: number
}

export const raceTuning = {
  /** How long speed takes to settle: quick to brake onto a wheel, slow to roll to a stop. */
  accelerate: 2.5,
  coast: 6,
  brake: 0.7,
  /** Passing needs a rider to be this much faster alone than the wheel ahead. */
  passMargin: 1.012,
  /** Seconds between an NPC's decisions: between `thinkLeast` and `thinkMost`. */
  thinkLeast: 1,
  thinkMost: 3,
} as const

const field: Record<Style, string[]> = {
  attacker: ['Sparky', 'Rocket'],
  engine: ['Tread', 'Biscuit'],
  sitter: ['Moxie', 'Nova'],
}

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
): RaceState => ({
  ...createRace(rideMeters({ layout, laps }), seed, traits),
  road: { ...raceRoad(layout, laps, rider), trainer },
})

export function createRace(raceMeters: number, seed: number, traits: FieldTraits = {}): RaceState {
  const random = draws(seed)
  const racer = (id: string, name: string, style: Style | null, row: number): Racer => ({
    id,
    name,
    style,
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
    traps: startTraps(),
    late: 0,
    traits: traits[style ?? 'rider'] ?? standardRider,
  })
  const order = (['attacker', 'engine', 'sitter'] as Style[])
    .map((style) => ({ style, at: random.next() }))
    .sort((a, b) => a.at - b.at)
  const npcs = order.map(({ style }, i) =>
    racer(style, field[style][random.next() < 0.5 ? 0 : 1]!, style, i + 1),
  )
  return {
    t: 0,
    raceMeters,
    road: null,
    racers: [racer('dog', 'You', null, 0), ...npcs],
    hand: [],
    meter: 0,
    active: [],
    cardsPlayed: 0,
    seed: random.seed(),
  }
}

export const dogOf = (r: RaceState): Racer => r.racers[0]!
export const activeCard = (r: RaceState, id: CardId): ActiveCard | undefined =>
  r.active.find((a) => a.id === id && r.t < a.until)
export const raceOver = (r: RaceState): boolean => dogOf(r).finishedAt !== null

/** Race time at the line plus Time Penalties, or null while still riding. */
export const raceTime = (x: Racer): number | null =>
  x.finishedAt === null ? null : x.finishedAt + penaltySeconds(x)

/** Riders in race order: finishers by time, then everyone else by distance. Penalties count as the road they cost. */
export function standings(r: RaceState): Racer[] {
  const place = (x: Racer) =>
    x.meters - (penaltySeconds(x) * Math.max(0, x.meters)) / Math.max(r.t, 1)
  return [...r.racers].sort((a, b) => {
    const at = raceTime(a),
      bt = raceTime(b)
    if (at !== null && bt !== null) return at - bt
    if (at !== null || bt !== null) return at !== null ? -1 : 1
    return place(b) - place(a)
  })
}

/** Rides everyone else to the line: with Time Penalties, who won is only known once they are all in. */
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
    meters: x.meters,
    speed: x.speed,
    seconds: r.t,
    power: x.effort * r.road.ftp,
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
  if (!r.hand.includes(id) || raceOver(r)) return r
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

/** Who is around a rider. Riders out in the wind don't count as a wheel until they are clear ahead. */
function around(racers: Racer[], self: Racer): Around {
  let ahead: Racer | null = null,
    behind: Racer | null = null
  for (const x of racers) {
    if (x === self || x.finishedAt !== null) continue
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

type RoadStep = {
  r: RaceState
  road: RaceRoad
  x: Racer
  t: number
  dt: number
  near: Around
  /** Share of FTP this rider means to ride at, and whether it is happy behind the wheel ahead. */
  want: number
  follow: boolean
  saving: number
  move: Move
  random: ReturnType<typeof draws>
}

/**
 * One rider's step on a Route. Speed comes from watts, mass and slope, as on a Route Ride, and nobody is ever slowed
 * for a mistake: a Speed Trap taken too fast only adds a Time Penalty.
 */
function stepOnRoad({ r, road, x, t, dt, near, want, follow, saving, move, random }: RoadStep) {
  const isDog = x.style === null
  const slope = routeSlope(road.layout, x.meters)
  const me = trapRider(r, x)!
  const trap = upcoming(me)
  const ahead = near.ahead
  const own = x.traits.drag
  const drag = own * (1 - saving)

  // NPCs ease off for a corner like a person does, some of them late, and then hold its target speed.
  const since = x.traps.brakingSince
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
    (o) => o !== x && o.finishedAt === null && Math.abs(o.meters - x.meters) < drafting.wheel * 0.6,
  )
  // Compared by effort, not speed: out of a corner everyone is slower than they are about to be.
  const faster =
    close &&
    (isDog || ahead.traps.brakingSince === null) &&
    steadySpeed(road, counted, slope, own) >
      steadySpeed(road, ahead.effort, slope, ahead.traits.drag * (1 - ahead.draft)) *
        (x.wide ? 1 : raceTuning.passMargin)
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
  const meters = x.meters + speed * dt
  const finishedAt =
    meters >= r.raceMeters ? r.t + (r.raceMeters - x.meters) / Math.max(speed, 0.01) : null
  const { traps } = judgeTraps({ ...me, speed, meters, seconds: t })
  const late =
    traps.next === x.traps.next || isDog
      ? x.late
      : lateBrake(styles[x.style!].aggression, random.next)
  return { speed, meters, effort: used, draft: wide ? 0 : saving, wide, finishedAt, traps, late }
}

/** Moves the Race on; finished riders coast. `effort` is the rider's measured power as a share of FTP. */
export function stepRace(r: RaceState, dt: number, effort: number): RaceState {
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
    const turning = road !== null && x.traps.brakingSince !== null
    const frontSince = near.ahead === null ? (x.frontSince ?? r.t) : null
    let { move, nextThink, lastAttackEnd } = x
    let want = effort,
      follow = false
    if (x.style) {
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
        const next = chooseMove(x.style, view, move, random.next)
        if (
          next.kind !== move.kind &&
          (move.kind === 'attack' || move.kind === 'surge' || move.kind === 'intervals')
        )
          lastAttackEnd = r.t
        move = next
        nextThink =
          r.t +
          raceTuning.thinkLeast +
          random.next() * (raceTuning.thinkMost - raceTuning.thinkLeast)
      }
      const ridden = rideMove(x.style, view, move, drag)
      want = ridden.effort
      follow = ridden.follow
    }

    if (road) {
      const ridden = stepOnRoad({ r, road, x, t, dt, near, want, follow, saving, move, random })
      const threshold = x.style ? styles[x.style].threshold : 1
      const legs = x.style ? tire(x.legs, ridden.effort / threshold, dt) : x.legs
      const tired = x.style ? (x.tired ? legs < legTuning.recovered : legs <= 0) : false
      return { ...x, ...ridden, legs, tired, move, nextThink, frontSince, lastAttackEnd }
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
    const threshold = x.style ? styles[x.style].threshold : 1
    const legs = x.style ? tire(x.legs, used / threshold, dt) : x.legs
    const tired = x.style ? (x.tired ? legs < legTuning.recovered : legs <= 0) : false
    const finishedAt =
      meters >= r.raceMeters ? r.t + (r.raceMeters - x.meters) / Math.max(speed, 0.01) : null
    return {
      ...x,
      meters,
      speed,
      effort: used,
      draft: saving,
      wide,
      legs,
      tired,
      move,
      nextThink,
      frontSince,
      lastAttackEnd,
      finishedAt,
    }
  })

  const earned =
    autopilot || raceOver(r)
      ? { hand: r.hand, meter: r.meter }
      : earn(r, effort, dt, random.next, dogOf(r).traits.cardSeconds)
  return {
    ...r,
    t,
    racers,
    ...earned,
    active: r.active.filter((a) => t < a.until),
    seed: random.seed(),
  }
}
