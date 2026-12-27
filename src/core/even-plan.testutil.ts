import type { Plan } from './plan'

/** The same Plan with every Challenge alike, for tests whose timings and targets don't depend on the Workout Shape. */
export function evenChallenges(plan: Plan, targetWatts: number): Plan {
  const hard = plan.phases.filter((p) => p.kind === 'challenge')
  const durationMs = hard.reduce((sum, p) => sum + p.durationMs, 0) / hard.length
  return {
    ...plan,
    phases: plan.phases.map((p) =>
      p.kind === 'challenge' ? { ...p, durationMs, targetWatts } : p,
    ),
  }
}
