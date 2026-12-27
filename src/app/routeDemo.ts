// The demo rider's clock: each screen tick is 0.1 s of riding, or five of them at ×5.
import { stepRoute, type RouteState } from '../route/routeSim'
import { nearTrap } from '../route/speedTraps'

export const demoTick = 0.1
export const fastFactor = 5

/** One screen tick. At ×5 it drops back to ×1 as soon as a Speed Trap is near, so the Brake can be felt and answered. */
export function demoStep(
  s: RouteState,
  input: { pedaling: boolean; push: boolean },
  fast: boolean,
): RouteState {
  let next = s
  for (let i = 0; i < (fast ? fastFactor : 1); i++) {
    if (i > 0 && nearTrap(next)) break
    next = stepRoute(next, demoTick, input)
    if (next.finished) break
  }
  return next
}
