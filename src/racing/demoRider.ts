// The demo's stand-in for real legs: two pads instead of a trainer, and both together to sprint. A real rider's watts replace this.
import { legTuning, tactics, tire } from './tactics'

export const demoRider = { pedal: 0.86, push: 1.3, sprint: 1.8, responseSeconds: 0.8 } as const

export type DemoRider = { effort: number; legs: number; tired: boolean }
export const freshRider = (): DemoRider => ({ effort: 0, legs: 1, tired: false })

/** `load` is what the trainer asks of each turn of the pedals: less than 1 on Autopilot. */
export function rideDemo(
  r: DemoRider,
  held: { pedal: boolean; push: boolean },
  load: number,
  dt: number,
  wobble = 0,
): DemoRider {
  const asked =
    held.push && held.pedal
      ? demoRider.sprint
      : held.push
        ? demoRider.push
        : held.pedal
          ? demoRider.pedal
          : 0
  const goal = Math.min(asked, r.tired ? tactics.tiredCap : Infinity) * load * (1 + wobble)
  const effort = r.effort + (goal - r.effort) * Math.min(1, dt / demoRider.responseSeconds)
  const legs = tire(r.legs, effort, dt)
  return { effort, legs, tired: r.tired ? legs < legTuning.recovered : legs <= 0 }
}
