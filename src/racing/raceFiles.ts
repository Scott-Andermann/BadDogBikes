import type { RouteLayout } from '../race/routes'
import { drafting } from './physics'
import type { Racer } from './raceSim'

export const twoFileWidth = 6
const passingWidth = 9
export const fileOffset = 1.1
const outsideOffset = 3.3
const mergeLookahead = 24
const roomAhead = 2 * drafting.wheel
const clearance = drafting.wheel - 1e-6
/** A rider alongside at a merge slows to this share of the other's speed to open a gap. */
const easeShare = 0.8

export const outsideFile = (lateral: number) => Math.abs(lateral) > fileOffset
const sharesSpace = (a: number, b: number) => Math.abs(a - b) < 2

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
  choose: (passing: boolean) => number
  limit: (lateral: number, speed: number) => number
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
) {
  const positions = roadPositions(racers, lap)
  const at = (rider: Racer) => positions.get(rider)!
  const order = [...racers].sort(
    (a, b) => at(b) - at(a) || b.meters - a.meters || (a.id < b.id ? -1 : 1),
  )
  const moved = new Map<Racer, Racer>()

  const stepFor = (rider: Racer): FileStep => {
    const current = rider.lateral!
    const pinch = fileEnd(layout, rider.meters, twoFileWidth)
    const merging = Math.min(pinch, brakingAt(rider))
    const outsideEnd = fileEnd(layout, rider.meters, passingWidth)
    const lookahead = Math.max(mergeLookahead, rider.speed * 2)
    const joining = merging - rider.meters <= lookahead
    const nextOf = (other: Racer) => moved.get(other) ?? other
    const neighbors = order.filter((other) => {
      const next = nextOf(other)
      return other !== rider && other.finishedAt === null && !next.traps.spill
    })
    const projected = (other: Racer) => {
      const next = moved.get(other)
      return at(other) + (next ? next.meters - other.meters : other.speed * dt)
    }
    const canEnter = (target: number, ahead = clearance) =>
      neighbors.every((other) => {
        const next = nextOf(other)
        const gap = at(other) - at(rider)
        const projectedGap = projected(other) - (at(rider) + rider.speed * dt)
        return (
          !sharesSpace(target, next.lateral!) ||
          (gap >= ahead && projectedGap >= clearance) ||
          (gap <= -clearance && projectedGap <= -clearance)
        )
      })

    return {
      canRejoin(speed) {
        const meters = at(rider) + speed * dt
        return neighbors.every((other) => {
          const next = nextOf(other)
          return (
            !sharesSpace(current, next.lateral!) || Math.abs(projected(other) - meters) >= clearance
          )
        })
      },
      choose(passing) {
        const side = Math.sign(current) || (racers.indexOf(rider) % 2 === 0 ? 1 : -1)
        const own = side * fileOffset
        if (joining) return canEnter(0) ? 0 : current
        if (current === 0) {
          if (canEnter(own)) return own
          return canEnter(-own) ? -own : 0
        }
        if (outsideFile(current)) {
          const closing = outsideEnd - rider.meters <= lookahead
          const nearbyAhead = neighbors.some(
            (other) =>
              !outsideFile(nextOf(other).lateral!) &&
              at(other) >= at(rider) - drafting.wheel &&
              at(other) < at(rider) + roomAhead,
          )
          return (closing || !nearbyAhead) && canEnter(own) ? own : current
        }
        if (passing) {
          if (canEnter(-own, roomAhead)) return -own
          const outside = side * outsideOffset
          const otherOutside = neighbors.some(
            (other) =>
              nextOf(other).lateral === -outside && Math.abs(at(other) - at(rider)) < roomAhead,
          )
          if (
            width >= passingWidth &&
            outsideEnd - rider.meters > lookahead &&
            !otherOutside &&
            canEnter(outside)
          )
            return outside
        }
        return current
      },
      limit(lateral, speed) {
        let end = lateral === 0 ? Infinity : (outsideFile(lateral) ? outsideEnd : pinch) - 0.01
        let ease = Infinity
        for (const other of order) {
          if (other === rider) break
          const next = moved.get(other)
          if (!next || other.finishedAt !== null || next.traps.spill) continue
          // The center rider must clear this gap before the stopped outside rider can enter it.
          const clearingMerge =
            lateral === 0 &&
            outsideFile(next.lateral!) &&
            next.speed === 0 &&
            at(other) - at(rider) < clearance
          const behind = rider.meters + projected(other) - at(rider) - drafting.wheel
          if (sharesSpace(lateral, next.lateral!)) end = Math.min(end, behind)
          // Not in each other's way yet: ease back, so the gap is open by the time they change file.
          else if (joining && !clearingMerge)
            ease = Math.min(ease, Math.max((behind - rider.meters) / dt, next.speed * easeShare))
        }
        return Math.min(speed, ease, Math.max(0, (end - rider.meters) / dt))
      },
    }
  }

  return (ride: (rider: Racer, file: FileStep) => Racer) => {
    for (const rider of order) moved.set(rider, ride(rider, stepFor(rider)))
    return racers.map((rider) => moved.get(rider)!)
  }
}
