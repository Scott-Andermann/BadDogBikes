import type { RouteLayout } from '../race/routes'
import { drafting } from './physics'
import type { Racer } from './raceSim'

export const twoFileWidth = 6
const passingWidth = 9
export const fileOffset = 1.1
const outsideOffset = 3.3
/** A merge starts this far out, or this many seconds out at speed, so there is road to open the gaps. */
const mergeLookahead = 60
const mergeSeconds = 5
/** Spare road each waiting rider leaves, and how hard they brake for their place in the queue. */
const queueMargin = 1
const queueBraking = 3
const roomAhead = 2 * drafting.wheel
const clearance = drafting.wheel - 1e-6
/** A rider alongside at a merge slows to this share of the other's speed to open a gap. */
const easeShare = 0.85
/** Metres a second sideways: one file over takes about 0.6 s. */
const crossSpeed = 3.7
/** The most a rider brakes for traffic, in m/s². */
const traffic = 6
/** Riders in the passing line head back this many merge distances before it closes, while there is road to zip in. */
const returnEarly = 3
/** The pack makes room only for a returning rider moving at least this fast (m/s). */
const rollingSpeed = 3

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

/** Where a rider heading for `file` is sideways after `dt`. */
export const cross = (lateral: number, file: number, dt: number) =>
  lateral + Math.max(-crossSpeed * dt, Math.min(crossSpeed * dt, file - lateral))

/** Road needed to lose the speed a rider is closing at. */
const braking = (closing: number) => Math.max(0, closing) ** 2 / (2 * traffic)

/** Distance at which a file must close, including restrictions that span the lap line. */
export function fileEnd(
  layout: RouteLayout | undefined,
  meters: number,
  widthNeeded: number,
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
    if (meters < to + offset) end = Math.min(end, Math.max(meters, from + offset))
  }
  return end
}

export type FileStep = {
  /** The file to head for. `outpaces` is whether this rider means to ride past a wheel. */
  choose: (passing: boolean, outpaces: (wheel: Racer) => boolean) => number
  limit: (file: number, speed: number) => number
  /** Stopped out of the way, or still getting back in. Nobody follows or waits for this rider. */
  aside: boolean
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
  dt: number,
  brakingAt: (rider: Racer) => number,
  lap?: number,
  stopped: (rider: Racer) => boolean = () => false,
) {
  const positions = roadPositions(racers, lap)
  const at = (rider: Racer) => positions.get(rider)!
  const order = [...racers].sort(
    (a, b) => at(b) - at(a) || b.meters - a.meters || (a.id < b.id ? -1 : 1),
  )
  const moved = new Map<Racer, Racer>()
  // Where each rider still waiting to merge aims to stop, if it has to.
  const holds = new Map<Racer, number>()

  // Where the road is closing, a stopped rider pulls to one side and leaves the pack. It stays out
  // until it has got back into the single file.
  const isAside = (rider: Racer) =>
    fileEnd(layout, rider.meters, twoFileWidth) - rider.meters <= mergeLookahead &&
    (stopped(rider) || (!!rider.aside && rider.lateral !== 0))

  const stepFor = (rider: Racer): FileStep => {
    const aside = isAside(rider)
    const lateral = rider.lateral!
    const current = fileOf(rider)
    const pinch = fileEnd(layout, rider.meters, twoFileWidth)
    const merging = Math.min(pinch, brakingAt(rider))
    const outsideEnd = fileEnd(layout, rider.meters, passingWidth)
    const lookahead = Math.max(mergeLookahead, rider.speed * mergeSeconds)
    const joining = merging - rider.meters <= lookahead
    const nextOf = (other: Racer) => moved.get(other) ?? other
    const returning = (x: Racer) =>
      outsideFile(fileOf(x)) &&
      fileEnd(layout, x.meters, passingWidth) - x.meters <= lookahead * returnEarly
    const neighbors = order.filter((other) => {
      const next = nextOf(other)
      return other !== rider && other.finishedAt === null && !next.traps.spill && !next.aside
    })
    const projected = (other: Racer) => {
      const next = moved.get(other)
      return at(other) + (next ? next.meters - other.meters : other.speed * dt)
    }
    /** Room to move to `target` without making anyone brake harder than traffic allows. */
    const canEnter = (target: number, ahead = clearance) =>
      neighbors.every((other) => {
        const next = nextOf(other)
        if (!inTheWay(lateral, target, next)) return true
        const gap = at(other) - at(rider)
        const projectedGap = projected(other) - (at(rider) + rider.speed * dt)
        // The extra room a move asks for is in the file it goes to, not behind the wheel it leaves.
        const room = inTheWay(target, target, next) ? ahead : clearance
        return gap > 0
          ? gap >= room + braking(rider.speed - next.speed) && projectedGap >= clearance
          : gap <= -clearance - braking(next.speed - rider.speed) && projectedGap <= -clearance
      })
    /** The nearest rider close enough ahead in `file` to draft. */
    const wheelIn = (file: number) =>
      neighbors
        .filter((other) => {
          const gap = at(other) - at(rider)
          return gap >= clearance && gap < drafting.reach && inTheWay(file, file, nextOf(other))
        })
        .at(-1)

    return {
      aside,
      canRejoin(speed) {
        const meters = at(rider) + speed * dt
        return neighbors.every((other) => {
          const next = nextOf(other)
          if (!inTheWay(lateral, current, next)) return true
          const gap = projected(other) - meters
          return gap >= clearance || gap <= -clearance - braking(next.speed - speed)
        })
      },
      choose(passing, outpaces) {
        const side = Math.sign(current) || (racers.indexOf(rider) % 2 === 0 ? 1 : -1)
        const own = side * fileOffset
        if (aside && stopped(rider)) return current === 0 ? own : current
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
          const nearbyAhead = neighbors.some(
            (other) =>
              !outsideFile(fileOf(nextOf(other))) &&
              at(other) >= at(rider) - drafting.wheel &&
              at(other) < at(rider) + roomAhead,
          )
          return (returning(rider) || !nearbyAhead) && canEnter(own) ? own : current
        }
        if (passing) {
          if (canEnter(-own, roomAhead)) return -own
          const outside = side * outsideOffset
          const otherOutside = neighbors.some(
            (other) =>
              fileOf(nextOf(other)) === -outside && Math.abs(at(other) - at(rider)) < roomAhead,
          )
          if (
            width >= passingWidth &&
            outsideEnd - rider.meters > lookahead * (returnEarly + 1) &&
            !otherOutside &&
            canEnter(outside)
          )
            return outside
          return current
        }
        // Nothing to draft here: take a free wheel in the other file, unless about to ride past it.
        const wheel = !wheelIn(current) && wheelIn(-own)
        return wheel && !outpaces(wheel) && canEnter(-own) ? -own : current
      },
      limit(file, speed) {
        // A rider rejoining from the side is already past the line, so nothing holds it there.
        const toCentre = !aside && (lateral !== 0 || file !== 0)
        // The far end of the road this file runs on. A rider still out of the centre holds short of it.
        const end = toCentre ? (outsideFile(file) ? outsideEnd : pinch) - 0.01 : Infinity
        // Riders waiting to merge queue a wheel apart, so the one in front always has room to.
        let hold = at(rider) + end - rider.meters
        if (joining && toCentre)
          for (const [other, ahead] of holds)
            if (other !== rider) hold = Math.min(hold, ahead - drafting.wheel - queueMargin)
        if (joining && toCentre) holds.set(rider, hold)
        let soft = Math.sqrt(2 * queueBraking * Math.max(0, hold - at(rider)))
        let hard = Math.max(0, (end - rider.meters) / dt)
        for (const other of order) {
          if (other === rider) break
          const next = moved.get(other)
          if (!next || other.finishedAt !== null || next.traps.spill || next.aside) continue
          const gap = projected(other) - at(rider) - drafting.wheel
          // The gap as it will be if this rider matches the other's speed.
          const follow = next.speed + (gap - next.speed * dt) * 0.8
          if (inTheWay(lateral, file, next)) {
            soft = Math.min(soft, follow)
            hard = Math.min(hard, Math.max(0, gap / dt))
          } else if (
            outsideFile(next.lateral!)
              ? returning(next) && next.speed >= rollingSpeed
              : joining || returning(rider)
          ) {
            // Not in each other's way yet: ease back, so the gap is open by the time they change file.
            soft = Math.min(soft, Math.max(follow, next.speed * easeShare))
          }
        }
        const gently = Math.max(soft, rider.speed - traffic * dt)
        return Math.max(0, Math.min(speed, gently, hard))
      },
    }
  }

  return (ride: (rider: Racer, file: FileStep) => Racer) => {
    for (const rider of order) moved.set(rider, ride(rider, stepFor(rider)))
    return racers.map((rider) => moved.get(rider)!)
  }
}
