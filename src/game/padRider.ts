// The demo's simulated legs: "pedal" rides the target and "push" rides above it until they tire.
// Only the demo has these; a real rider brings their own.

export type PadRider = {
  watts: number
  cadence: number
  /** Freshness, 0–1. */
  legs: number
  /** Seconds ridden, for a natural wobble. */
  t: number
}

const body = {
  responseSeconds: 0.8,
  /** Watts with no pad held, as a share of the Plan. */
  idleFraction: 0.35,
  pushRaise: 0.15,
  /** Seconds of full pushing the legs last, and how long they take to come back. */
  pushSeconds: 20,
  pushRecovery: 40,
  maxFtp: 1.5,
} as const

export const createPadRider = (watts: number): PadRider => ({ watts, cadence: 90, legs: 1, t: 0 })

export function stepPadRider(
  r: PadRider,
  dt: number,
  input: { pedaling: boolean; push: boolean; targetWatts: number; planWatts: number; ftp: number },
): PadRider {
  const { pedaling, push, targetWatts: target, planWatts, ftp } = input
  const wobble = 1 + 0.03 * Math.sin(r.t * 2.3)
  const effort = push ? Math.min(1, r.legs * 5) : 0
  const pushed = Math.max(
    target,
    Math.min(target * (1 + body.pushRaise * effort), ftp * body.maxFtp),
  )
  const goal = pedaling || push ? pushed * wobble : planWatts * body.idleFraction
  const k = Math.min(1, dt / body.responseSeconds)
  return {
    watts: r.watts + (goal - r.watts) * k,
    cadence: r.cadence + ((push ? 98 : pedaling ? 90 : 45) - r.cadence) * k,
    legs: Math.min(
      1,
      Math.max(0, r.legs + dt * ((1 - effort) / body.pushRecovery - effort / body.pushSeconds)),
    ),
    t: r.t + dt,
  }
}
