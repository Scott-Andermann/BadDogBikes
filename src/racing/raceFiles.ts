import type { RouteLayout } from '../race/routes'
import { drafting } from './physics'
import type { Racer } from './raceSim'

export const twoFileWidth = 6
const passingWidth = 9
export const fileOffset = 1.1
const outsideOffset = 3.3
export const mergeLookahead = 24
const roomAhead = 2 * drafting.wheel
const clearance = drafting.wheel - 1e-6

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

/** Work front to back so a following rider can use the space the rider ahead actually leaves. */
export function fileSteps(
  racers: Racer[],
  layout: RouteLayout | undefined,
  width: number,
  dt: number,
  brakingAt: (rider: Racer) => number,
) {
  const order = [...racers].sort((a, b) => b.meters - a.meters || (a.id < b.id ? -1 : 1))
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
    const projected = (other: Racer) => moved.get(other)?.meters ?? other.meters + other.speed * dt
    const canEnter = (target: number, ahead = clearance) =>
      neighbors.every((other) => {
        const next = nextOf(other)
        const gap = other.meters - rider.meters
        const projectedGap = projected(other) - (rider.meters + rider.speed * dt)
        return (
          !sharesSpace(target, next.lateral!) ||
          (gap >= ahead && projectedGap >= clearance) ||
          (gap <= -clearance && projectedGap <= -clearance)
        )
      })

    return {
      canRejoin(speed) {
        const meters = rider.meters + speed * dt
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
              other.meters >= rider.meters - drafting.wheel &&
              other.meters < rider.meters + roomAhead,
          )
          return (closing || !nearbyAhead) && canEnter(own) ? own : current
        }
        if (passing && rider.speed > 2) {
          if (canEnter(-own, roomAhead)) return -own
          const outside = side * outsideOffset
          const otherOutside = neighbors.some(
            (other) =>
              nextOf(other).lateral === -outside &&
              Math.abs(other.meters - rider.meters) < roomAhead,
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
        for (const other of order) {
          if (other === rider) break
          const next = moved.get(other)
          if (
            next &&
            other.finishedAt === null &&
            !next.traps.spill &&
            (joining || sharesSpace(lateral, next.lateral!))
          ) {
            end = Math.min(end, next.meters - drafting.wheel)
          }
        }
        return Math.min(speed, Math.max(0, (end - rider.meters) / dt))
      },
    }
  }

  return (ride: (rider: Racer, file: FileStep) => Racer) => {
    for (const rider of order) moved.set(rider, ride(rider, stepFor(rider)))
    return racers.map((rider) => moved.get(rider)!)
  }
}
