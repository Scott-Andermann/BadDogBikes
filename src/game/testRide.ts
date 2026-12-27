// Test helper: the demo rider pedaling through a Challenge, one step at a time.
import { onAutopilot, stepChallenge, targetWatts, type ChallengeState } from './challengeSim'
import { stepPadRider, type PadRider } from './padRider'

/** The rider travels with the state, so a test can branch one Challenge into two. */
export type Ridden = ChallengeState & { rider?: PadRider }

/** `atPlan`: the rider ignores a Shortcut's raise and rides the Plan's watts. */
export function pedalStep(
  s: Ridden,
  dt: number,
  input: { pedaling: boolean; push?: boolean; atPlan?: boolean; slope?: number },
): Ridden {
  if (s.t >= s.durationS) return s
  const rider = stepPadRider(
    s.rider ?? { watts: s.power, cadence: s.cadence, legs: 1, t: s.t },
    dt,
    {
      pedaling: input.pedaling,
      push: !!input.push && !onAutopilot(s),
      targetWatts: input.atPlan ? s.planWatts : targetWatts(s),
      planWatts: s.planWatts,
      ftp: s.ftp,
    },
  )
  return {
    ...stepChallenge(s, dt, { watts: rider.watts, cadence: rider.cadence, slope: input.slope }),
    rider,
  }
}
