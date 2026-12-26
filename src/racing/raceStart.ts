// What comes before a Race: a lone warm-up on the same road, a fade to the start line, and a countdown.
import { dogOf, type RaceState } from './raceSim'

export const raceStart = {
  defaultWarmupSeconds: 180,
  mostWarmupSeconds: 600,
  warmupStepSeconds: 30,
  fadeSeconds: 1,
  countdownSeconds: 10,
  /** How long the screen stays black after the move to the start line, so the scene has time to follow. */
  darkSeconds: 0.5,
} as const

export function warmupDuration(text: string): number | null {
  const match = /^(\d+)(?::([0-5]\d))?$/.exec(text.trim())
  if (!match) return null
  return Math.min(raceStart.mostWarmupSeconds, Number(match[1]) * 60 + Number(match[2] ?? 0))
}

export type RaceStart = {
  phase: 'warmup' | 'fade' | 'countdown' | 'race'
  /** Seconds left in this phase. */
  left: number
  /** Seconds of warm-up ridden, for the rider's Rep. */
  warmedSeconds: number
  fadeIn?: boolean
}

export const startOf = (warmupSeconds: number): RaceStart =>
  warmupSeconds > 0
    ? { phase: 'warmup', left: warmupSeconds, warmedSeconds: 0 }
    : { phase: 'countdown', left: raceStart.countdownSeconds, warmedSeconds: 0 }

/** Ends the warm-up now. */
export const endWarmup = (s: RaceStart): RaceStart =>
  s.phase === 'warmup' ? { ...s, phase: 'fade', left: raceStart.fadeSeconds } : s

export function stepStart(s: RaceStart, dt: number): RaceStart {
  if (s.phase === 'race') return s
  const left = s.left - dt
  const next = {
    ...s,
    left,
    warmedSeconds: s.warmedSeconds + (s.phase === 'warmup' ? Math.min(dt, s.left) : 0),
  }
  // Ten steps of 0.1 don't add up to exactly 1.
  if (left > 1e-6) return next
  if (s.phase === 'warmup') return endWarmup(next)
  if (s.phase === 'fade')
    return { ...next, phase: 'countdown', left: raceStart.countdownSeconds, fadeIn: true }
  return { ...next, phase: 'race', left: 0 }
}

/** How dark the scene is, from 0 to 1. It is fully dark while the rider is moved to the start line. */
export function darkness(s: RaceStart): number {
  if (s.phase === 'fade') return 1 - s.left / raceStart.fadeSeconds
  if (s.phase !== 'countdown' || !s.fadeIn) return 0
  const shown = raceStart.countdownSeconds - s.left - raceStart.darkSeconds
  return Math.min(1, Math.max(0, 1 - shown / raceStart.fadeSeconds))
}

/** The Race's road with nobody else on it and no Speed Traps to judge. Only a road that isn't a loop ends. */
export function warmupFor(race: RaceState): RaceState {
  const { road } = race
  return {
    ...race,
    raceMeters: road && !road.layout.loop ? road.layout.lengthMeters : Infinity,
    widthMeters: undefined,
    racers: [{ ...dogOf(race), meters: 0, lateral: undefined }],
    road: road && { ...road, layout: { ...road.layout, traps: [] } },
  }
}
