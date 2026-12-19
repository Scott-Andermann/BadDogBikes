// Where the Dog and rival are on the race track. Pure display state derived from the Ride and the
// Challenge sim; nothing here feeds back into the sim (ADR 0001).
import { onShortcut, openShortcut, sim, type ChallengeState } from '../game/challengeSim'

export type ShortcutCorner = {
  id: string; entryMeters: number; exitMeters: number; lengthMeters: number
  /** Rise over run in equal steps along the Shortcut. The main roads are flat. */
  slopes: number[]
}
export type TrackLayout = { lapMeters: number; shortcuts: ShortcutCorner[] }

export const track = {
  /** On-screen speed when riding the Plan, in meters per real second. Picked to feel fast. */
  metersPerSecond: 14,
  gapScale: 8,
  /** Least warning before a Shortcut entry, in seconds. */
  reactSeconds: 2,
  /** How long the Dog takes to settle into a new speed, so phase changes never jolt. */
  easeSeconds: 0.6,
} as const

export type TrackState = {
  /** Distance along the main road since the Ride began. On a Shortcut, the main-road point it is level with. */
  dogMeters: number
  /** Current speed, where 1 is riding the Plan. */
  speed: number
  /** The Shortcut the Dog has committed to, until it rejoins the main road. */
  lane: Corner | null
  /** The corner the current Shortcut offer belongs to. */
  offered: Corner | null
}

export const startTrack = (): TrackState => ({ dogMeters: 0, speed: 0, lane: null, offered: null })

/** Advances the Dog. A Shortcut ends when the Dog reaches its exit, whatever the Challenge is doing. */
export function advanceTrack(prev: TrackState, seconds: number, targetSpeed: number): TrackState {
  const speed = prev.speed + (Math.max(0, targetSpeed) - prev.speed) * Math.min(1, seconds / track.easeSeconds)
  const dogMeters = prev.dogMeters + speed * track.metersPerSecond * seconds
  return { ...prev, speed, dogMeters, lane: prev.lane && dogMeters < prev.lane.exitAbs ? prev.lane : null }
}

/** The sim's Dog speed over one step, where 1 is riding the Plan. */
export function challengeSpeed(before: ChallengeState, after: ChallengeState): number {
  const dt = after.t - before.t
  if (dt <= 0) return 1
  return Math.max(0, after.dogDist - before.dogDist) / dt
}

export const lapOf = (dogMeters: number, layout: TrackLayout): number => Math.floor(dogMeters / layout.lapMeters) + 1

export const rivalMeters = (state: TrackState, s: ChallengeState): number =>
  state.dogMeters + (s.rivalDist - s.dogDist) * track.gapScale

/** A Shortcut corner at absolute main-road distances. */
type Corner = { index: number; entryAbs: number; exitAbs: number }

/** The first Shortcut corner whose entry is still ahead of the Dog. */
function nextCorner(layout: TrackLayout, dogMeters: number): Corner | null {
  const lap = Math.floor(dogMeters / layout.lapMeters) * layout.lapMeters
  let best: Corner | null = null
  for (const base of [lap, lap + layout.lapMeters]) {
    for (const [index, c] of layout.shortcuts.entries()) {
      const entryAbs = base + c.entryMeters
      if (entryAbs <= dogMeters || (best && best.entryAbs <= entryAbs)) continue
      const exitAbs = base + (c.exitMeters >= c.entryMeters ? c.exitMeters : c.exitMeters + layout.lapMeters)
      best = { index, entryAbs, exitAbs }
    }
  }
  return best
}

/** Typical Dog speed while holding a Shortcut's raised target. */
const shortcutPace = 1 + sim.shortcutRaise + sim.shortcutSpeed

/**
 * Opens a Shortcut as the Dog nears a Shortcut corner, while the Rig's budget lasts.
 * The window closes when the Dog reaches the entry, or after the sim's usual window.
 */
export function offerShortcut(
  s: ChallengeState, state: TrackState, layout: TrackLayout, budget: number,
): { s: ChallengeState; state: TrackState } {
  const open = openShortcut(s)
  if (open !== null && state.offered && !state.lane && state.dogMeters >= state.offered.entryAbs) {
    // The Dog rode past the entry before the window ran out: the corner is gone, so is the Shortcut.
    const shortcuts = s.shortcuts.map((spot, i) => (i === open ? { ...spot, closesAt: s.t } : spot))
    return { s: { ...s, shortcuts }, state }
  }
  if (s.shortcuts.length >= budget || state.lane || onShortcut(s) || openShortcut(s) !== null) return { s, state }
  const corner = nextCorner(layout, state.dogMeters)
  if (!corner || s.durationS - s.t < sim.shortcutMin) return { s, state }
  const metersPerSecond = track.metersPerSecond * Math.max(state.speed, 0.5)
  if (state.offered && state.offered.entryAbs === corner.entryAbs) return { s, state }
  const distance = corner.entryAbs - state.dogMeters
  if (distance > metersPerSecond * sim.shortcutWindow) return { s, state }
  if (distance < metersPerSecond * track.reactSeconds) return { s, state }
  const spot = {
    opensAt: s.t,
    closesAt: s.t + Math.min(sim.shortcutWindow, distance / metersPerSecond),
    // Long enough to reach the far end at Shortcut pace, within the 20–30 s rule.
    duration: Math.min(sim.shortcutMax, Math.max(sim.shortcutMin, (corner.exitAbs - state.dogMeters) / (track.metersPerSecond * shortcutPace))),
  }
  return { s: { ...s, shortcuts: [...s.shortcuts, spot] }, state: { ...state, offered: corner } }
}

/** The slope under the Dog, for the trainer to simulate. */
export function slopeAt({ lane, dogMeters }: TrackState, layout: TrackLayout): number {
  if (!lane || dogMeters < lane.entryAbs) return 0
  const { slopes } = layout.shortcuts[lane.index]!
  return slopes[Math.floor(((dogMeters - lane.entryAbs) / (lane.exitAbs - lane.entryAbs)) * slopes.length)] ?? 0
}

/** Commits the Dog to the Shortcut on offer. It keeps to the main road until the fork. */
export const takeLane = (state: TrackState): TrackState => ({ ...state, lane: state.offered })

export type ShortcutView = { shortcut: 'none' | 'open' | 'riding'; index: number }

/** What the race view should show for Shortcuts right now. `index` is the Shortcut corner, or -1. */
export function shortcutView(s: ChallengeState | null, state: TrackState): ShortcutView {
  if (state.lane) return { shortcut: 'riding', index: state.lane.index }
  if (s && openShortcut(s) !== null && state.offered) return { shortcut: 'open', index: state.offered.index }
  return { shortcut: 'none', index: -1 }
}
