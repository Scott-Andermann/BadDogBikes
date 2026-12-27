import type { RouteLayout } from '../race/routes'
import { drafting } from './physics'
import type { Racer } from './raceSim'

export const twoFileWidth = 6
const passingWidth = 9
export const fileOffset = 1.1
const outsideOffset = 3.3
/** Where a stopped rider pulls over, past the passing line if the road is that wide. */
const roadsideOffset = 4.8
/** A merge starts this far out, or this many seconds out at speed, so there is road to open the gaps. */
const mergeLookahead = 60
const mergeSeconds = 5
/** Spare road each waiting rider leaves, and how hard riders brake for slower ones they can see coming. */
const queueMargin = 1
const easyBraking = 3
/** Road two riders side by side on the grid need to get into one file. */
export const mergeRoom = 2 * drafting.wheel
const roomAhead = 2 * drafting.wheel
const clearance = drafting.wheel - 1e-6
/** A rider alongside at a merge slows to this share of the other's speed to open a gap, or less if road is short. */
const easeShare = 0.85
const leastEaseShare = 0.5
/** The pack lets a rider back in from the roadside at this share of its speed: below what that rider eases to. */
const zipShare = 0.7
/** Metres a second sideways: one file over takes about 0.6 s. */
const crossSpeed = 3.7
/** The most a rider brakes for traffic, in m/s². */
const traffic = 6
/** Riders in the passing line head back this many merge distances before it closes, while there is road to zip in. */
const returnEarly = 3
/** The pack makes room only for a returning rider moving at least this fast (m/s). */
const rollingSpeed = 3
/** Road a pulled-over rider needs between the middle of the bike and the edge. */
const bikeRoom = 0.6
/** How early they move in for a narrower stretch. */
const narrowingAhead = 15

export const outsideFile = (lateral: number) => Math.abs(lateral) > fileOffset

/** The file a rider is in, or is moving to. */
const fileOf = (rider: Racer) => rider.file ?? rider.lateral!

/** Whether a rider heading from `from` to `to` sideways is in the way of `other`, anywhere on either path. */
const inTheWay = (from: number, to: number, other: Racer) =>
  Math.max(Math.min(from, to), Math.min(other.lateral!, fileOf(other))) -
    Math.min(Math.max(from, to), Math.max(other.lateral!, fileOf(other))) <
  2

/** Whether `other` is a wheel in `rider`'s file, or crossing it. */
export const sharesFile = (rider: Racer, other: Racer) =>
  rider.lateral === undefined || inTheWay(fileOf(rider), fileOf(rider), other)

/** Whether the riders behind make room for one coming back from the roadside: only if it is up to their speed. */
const zipsIn = (rider: Racer, behind: Racer) =>
  rider.speed >= Math.max(rollingSpeed, behind.speed * zipShare)

/** Where a rider heading for `file` is sideways after `dt`. */
export const cross = (lateral: number, file: number, dt: number) =>
  lateral + Math.max(-crossSpeed * dt, Math.min(crossSpeed * dt, file - lateral))

/** Road needed to lose the speed a rider is closing at, without braking hard. */
const braking = (closing: number) => Math.max(0, closing) ** 2 / (2 * easyBraking)

/** Distance at which a file must close, including restrictions that span the lap line. None count past `finish`. */
export function fileEnd(
  layout: RouteLayout | undefined,
  meters: number,
  widthNeeded: number,
  finish = Infinity,
): number {
  if (!layout) return Infinity
  const restricted = [
    ...layout.traps.map((trap) => ({ from: trap.brakeMeters, to: trap.exitMeters })),
    ...(layout.widthSections ?? [])
      .filter((section) => section.widthMeters < widthNeeded)
      .map((section) => ({ from: section.fromMeters, to: section.toMeters })),
  ]
  let end = Infinity
  for (const { from, to } of restricted) {
    const lap = layout.loop ? Math.floor((meters - to) / layout.lengthMeters) + 1 : 0
    const offset = lap * layout.lengthMeters
    if (meters < to + offset && from + offset < finish)
      end = Math.min(end, Math.max(meters, from + offset))
  }
  return end
}

/** How far out a stopped rider pulls over: clear of the files, or as near the edge as the road allows. */
function roadside(layout: RouteLayout | undefined, meters: number, width: number): number {
  const here = layout?.loop
    ? meters - Math.floor(meters / layout.lengthMeters) * layout.lengthMeters
    : meters
  const widths = (layout?.widthSections ?? [])
    .filter((x) => here >= x.fromMeters - narrowingAhead && here < x.toMeters)
    .map((x) => x.widthMeters)
  return Math.min(roadsideOffset, Math.min(width, ...widths) / 2 - bikeRoom)
}

export type FileStep = {
  /** The file to head for. `outpaces` is whether this rider means to ride past a wheel. */
  choose: (passing: boolean, outpaces: (wheel: Racer) => boolean, dropping?: boolean) => number
  /** Whether a rider done pulling can ease off without holding up someone on its wheel. */
  canDrop: () => boolean
  limit: (file: number, speed: number) => number
  /** Whether a rider heading for `file` is pulled over. Nobody follows or waits for them. */
  aside: (file: number) => boolean
  canRejoin: (speed: number) => boolean
}

export function roadGap(from: number, to: number, lap?: number): number {
  const gap = to - from
  return lap === undefined ? gap : gap - Math.round(gap / lap) * lap
}

function roadPositions(racers: Racer[], lap?: number): Map<Racer, number> {
  const positions = new Map(
    racers.map((x) => [x, lap ? x.meters - Math.floor(x.meters / lap) * lap : x.meters]),
  )
  if (!lap || racers.length < 2) return positions
  const sorted = [...racers].sort((a, b) => positions.get(a)! - positions.get(b)!)
  // Cut the loop in the largest empty space so the pack can be processed front to back.
  let widest = positions.get(sorted[0]!)! + lap - positions.get(sorted.at(-1)!)!
  let seam = 0
  for (let i = 1; i < sorted.length; i++) {
    const gap = positions.get(sorted[i]!)! - positions.get(sorted[i - 1]!)!
    if (gap > widest) {
      widest = gap
      seam = i
    }
  }
  for (const rider of sorted.slice(0, seam)) positions.set(rider, positions.get(rider)! + lap)
  return positions
}

/** Work front to back so a following rider can use the space the rider ahead actually leaves. */
export function fileSteps(
  racers: Racer[],
  layout: RouteLayout | undefined,
  width: number,
  finish: number,
  dt: number,
  brakingAt: (rider: Racer) => number,
  lap?: number,
  stopped: (rider: Racer) => boolean = () => false,
  scale = 1,
) {
  // Everything here is road: how fast a rider moves along it, not how fast they pedal.
  const pace = (rider: Racer) => rider.speed * scale
  const positions = roadPositions(racers, lap)
  const at = (rider: Racer) => positions.get(rider)!
  const order = [...racers].sort(
    (a, b) => at(b) - at(a) || b.meters - a.meters || (a.id < b.id ? -1 : 1),
  )
  const moved = new Map<Racer, Racer>()
  // Where each rider still waiting to merge aims to stop, if it has to.
  const holds: number[] = []

  const stepFor = (rider: Racer): FileStep => {
    // Like a rider in a Spill, one who stops is off the line until there is a gap to get back into.
    const aside = stopped(rider) || !!rider.aside
    const lateral = rider.lateral!
    const current = fileOf(rider)
    const side = Math.sign(current) || (racers.indexOf(rider) % 2 === 0 ? 1 : -1)
    const own = side * fileOffset
    /** Seconds this rider needs to get to the middle of the road. */
    const crossing = Math.abs(lateral) / crossSpeed
    const edge = side * roadside(layout, rider.meters, width)
    const pinch = fileEnd(layout, rider.meters, twoFileWidth, finish)
    const merging = Math.min(pinch, brakingAt(rider))
    const outsideEnd = fileEnd(layout, rider.meters, passingWidth, finish)
    const lookahead = Math.max(mergeLookahead, pace(rider) * mergeSeconds)
    const joining = merging - rider.meters <= lookahead
    const nextOf = (other: Racer) => moved.get(other) ?? other
    const returning = (x: Racer) =>
      outsideFile(fileOf(x)) &&
      fileEnd(layout, x.meters, passingWidth, finish) - x.meters <= lookahead * returnEarly
    const neighbors = order.filter((other) => {
      const next = nextOf(other)
      return other !== rider && other.finishedAt === null && !next.traps.spill && !next.aside
    })
    const projected = (other: Racer) => {
      const next = moved.get(other)
      return at(other) + (next ? next.meters - other.meters : pace(other) * dt)
    }
    /** Room to move to `target` without making anyone brake harder than traffic allows. */
    const canEnter = (target: number, ahead = clearance) =>
      neighbors.every((other) => {
        const next = nextOf(other)
        if (!inTheWay(lateral, target, next)) return true
        // Moving away from a wheel in the file being left needs no more room than staying: `limit`
        // keeps them apart on the way out.
        if (!aside && inTheWay(lateral, current, next) && !inTheWay(target, target, next))
          return true
        const gap = at(other) - at(rider)
        const projectedGap = projected(other) - (at(rider) + pace(rider) * dt)
        return gap > 0
          ? gap >= ahead + braking(pace(rider) - pace(next)) && projectedGap >= clearance
          : gap <= -clearance - braking(pace(next) - pace(rider)) && projectedGap <= -clearance
      })
    /** The nearest rider close enough ahead in `file` to draft. */
    const wheelIn = (file: number) =>
      neighbors
        .filter((other) => {
          const gap = at(other) - at(rider)
          return gap >= clearance && gap < drafting.reach && inTheWay(file, file, nextOf(other))
        })
        .at(-1)
    /** Whether anyone in `file` is behind this rider, or level, and close enough to hold up. */
    const holdsUp = (file: number) =>
      neighbors.some((other) => {
        const gap = at(other) - at(rider)
        return gap > -drafting.reach && gap < clearance && inTheWay(file, file, nextOf(other))
      })
    const outside = side * outsideOffset
    /** Whether the passing line is free, with road enough to use it and get back. */
    const outsideOpen = () =>
      width >= passingWidth &&
      outsideEnd - rider.meters > lookahead * (returnEarly + 1) &&
      canEnter(outside)
    /** Where a rider done pulling can get out of the way of those behind. */
    const dropTo = () => {
      if (!holdsUp(outside) && outsideOpen()) return outside
      return !holdsUp(-own) && canEnter(-own) ? -own : null
    }
    /** Whether the wheel ahead in the passing line is dropping back rather than going by. */
    const droppingAhead = () =>
      neighbors.some((other) => {
        const next = nextOf(other)
        const gap = at(other) - at(rider)
        return (
          gap > 0 && gap < drafting.reach && fileOf(next) === outside && next.move.kind === 'swap'
        )
      })

    return {
      canDrop: () =>
        aside ||
        outsideFile(current) ||
        !holdsUp(current) ||
        (!joining && current !== 0 && dropTo() !== null),
      aside: (file) => aside && file === edge,
      canRejoin(speed) {
        const meters = at(rider) + speed * scale * dt
        return neighbors.every((other) => {
          const next = nextOf(other)
          if (!inTheWay(lateral, current, next)) return true
          const gap = projected(other) - meters
          return gap >= clearance || gap <= -clearance - braking(pace(next) - speed * scale)
        })
      },
      choose(passing, outpaces, dropping = false) {
        if (aside) {
          const file = joining ? 0 : own
          // Too close to the line to get across first: stay out until past it.
          const road = pinch - rider.meters
          const late = road > 0 && road < 1 + pace(rider) * 1.5 * crossing
          return !stopped(rider) && !late && canEnter(file) ? file : edge
        }
        if (joining) {
          if (canEnter(0)) return 0
          // Out in the passing line, get back to the pack first.
          return outsideFile(current) && canEnter(own) ? own : current
        }
        if (current === 0) {
          if (canEnter(own)) return own
          return canEnter(-own) ? -own : 0
        }
        if (outsideFile(current)) {
          // Only someone in this rider's own file, still being overtaken, is a reason to stay out:
          // the file is as good a place as the passing line to ride by the other one.
          const overtaking = neighbors.some((other) => {
            const gap = at(other) - at(rider)
            return (
              gap >= -drafting.wheel &&
              gap < roomAhead &&
              inTheWay(own, own, nextOf(other)) &&
              outpaces(other)
            )
          })
          // One dropping back lets the others by, unless it is in someone's way out here too.
          const staying = overtaking || (dropping && holdsUp(own) && !holdsUp(current))
          if ((returning(rider) || !staying) && canEnter(own)) return own
          // Stuck behind someone slower: either file will do, if it has the room to ride on.
          if (passing) for (const file of [own, -own]) if (canEnter(file, roomAhead)) return file
          return current
        }
        if (dropping && holdsUp(own)) return dropTo() ?? current
        if (passing) {
          if (canEnter(-own, roomAhead)) return -own
          return !droppingAhead() && outsideOpen() ? outside : current
        }
        // Nothing to draft here: take a free wheel in the other file, unless about to ride past it.
        const wheel = !wheelIn(current) && wheelIn(-own)
        return wheel && !outpaces(wheel) && canEnter(-own) ? -own : current
      },
      limit(file, ridden) {
        const speed = ridden * scale
        if (aside && file === edge) {
          if (stopped(rider)) return ridden
          // Rolling again, it lets those ahead go, and any behind who are much faster, and gets in behind.
          const target = joining ? 0 : own
          const road = Math.max(1, merging - rider.meters - drafting.wheel)
          let soft = Infinity
          for (const other of neighbors) {
            const gap = projected(other) - at(rider)
            const yielding = gap < 0 && zipsIn(rider, other)
            if (yielding || gap <= -drafting.wheel || !inTheWay(target, target, nextOf(other)))
              continue
            const short = drafting.wheel + queueMargin - gap
            if (short <= 0) continue
            const share = Math.max(leastEaseShare, Math.min(easeShare, 1 - (1.5 * short) / road))
            soft = Math.min(soft, pace(other) * share)
          }
          return Math.min(speed, Math.max(soft, pace(rider) - traffic * dt)) / scale
        }
        // The far end of the road this file runs on. A rider still out of the centre holds short of it.
        const close = outsideFile(file) ? outsideEnd : pinch
        // One getting back in from the roadside may already be past that line.
        const toCentre = (lateral !== 0 || file !== 0) && close > rider.meters
        const end = toCentre ? close - 0.01 : Infinity
        let soft = Infinity
        if (toCentre && file === 0) {
          soft = (end - rider.meters) / Math.max(dt, crossing)
        } else if (toCentre) {
          // Riders waiting to merge queue a wheel apart, so the one in front always has room to.
          let hold = at(rider) + end - rider.meters
          if (joining) {
            for (const ahead of holds) hold = Math.min(hold, ahead - drafting.wheel - queueMargin)
            holds.push(hold)
          }
          // Slow enough to stop there, or to cross over in the road that is left.
          const road = Math.max(0, hold - at(rider))
          soft = easyBraking * (Math.sqrt(crossing ** 2 + (2 * road) / easyBraking) - crossing)
        }
        let hard = Math.max(0, (end - rider.meters) / dt)
        for (const other of order) {
          if (other === rider) break
          const next = moved.get(other)
          if (!next || other.finishedAt !== null || next.traps.spill) continue
          if (next.aside && !zipsIn(next, rider)) continue
          const gap = projected(other) - at(rider) - drafting.wheel
          // The gap as it will be if this rider matches the other's speed.
          const spare = gap - pace(next) * dt
          const behind = (room: number) =>
            pace(next) + Math.min(room * 0.6, Math.sqrt(2 * easyBraking * Math.max(0, room)))
          if (!next.aside && inTheWay(lateral, file, next)) {
            soft = Math.min(soft, behind(spare))
            hard = Math.min(hard, Math.max(0, gap / dt))
          } else if (
            next.aside ||
            (outsideFile(next.lateral!)
              ? returning(next) && next.speed >= rollingSpeed
              : joining || returning(rider))
          ) {
            // Not in each other's way yet: ease back, so the gap is open by the time they change file.
            const road = Math.max(
              1,
              (joining ? merging : outsideEnd) - rider.meters - drafting.wheel,
            )
            const needed = 1 - (1.5 * (queueMargin - spare)) / road
            const share = Math.max(leastEaseShare, Math.min(easeShare, needed))
            // Leave a little over a wheel, or the other rider never quite fits.
            soft = Math.min(soft, Math.max(behind(spare - queueMargin), pace(next) * share))
          }
        }
        const gently = Math.max(soft, pace(rider) - traffic * dt)
        return Math.max(0, Math.min(speed, gently, hard)) / scale
      },
    }
  }

  return (ride: (rider: Racer, file: FileStep) => Racer) => {
    for (const rider of order) moved.set(rider, ride(rider, stepFor(rider)))
    return racers.map((rider) => moved.get(rider)!)
  }
}
