// Where the Dog and rival are on the race track. Pure display state derived from the Ride and the
// Challenge sim; nothing here feeds back into the sim (ADR 0001).
import { onShortcut, openShortcut, sim, type ChallengeState } from '../game/challengeSim'

export type ShortcutCorner = { id: string; entryMeters: number; exitMeters: number; lengthMeters: number }
export type TrackLayout = { lapMeters: number; shortcuts: ShortcutCorner[] }

export const track = { minutesPerLap: 10, gapScale: 8, /** Least warning before a Shortcut entry, in seconds. */ reactSeconds: 2 } as const

/** A Shortcut being ridden. `meters` is negative while still riding the main road up to its entry. */
export type Lane = {
  index: number
  entryAbs: number
  exitAbs: number
  lengthMeters: number
  takenAtMeters: number
  startT: number
  duration: number
  meters: number
}

export type TrackState = {
  /** Distance along the main road since the Ride began. Never decreases. */
  dogMeters: number
  lane: Lane | null
  /** The corner the current Shortcut offer belongs to, as an absolute entry distance. */
  offered: Corner | null
}

export const startTrack = (): TrackState => ({ dogMeters: 0, lane: null, offered: null })

export const metersPerMinute = (layout: TrackLayout) => layout.lapMeters / track.minutesPerLap

/** Advances the Dog along the main road. Frozen while on a Shortcut, which `syncLane` moves instead. */
export function advanceTrack(prev: TrackState, layout: TrackLayout, deltaMinutes: number, speedFactor: number): TrackState {
  if (prev.lane) return prev
  return { ...prev, dogMeters: prev.dogMeters + metersPerMinute(layout) * deltaMinutes * Math.max(0, speedFactor) }
}

/** The sim's Dog speed over one step, where 1 is riding the Plan. */
export function challengeSpeed(before: ChallengeState, after: ChallengeState): number {
  const dt = after.t - before.t
  if (dt <= 0) return 1
  return Math.max(0, after.dogDist - before.dogDist) / dt
}

export const lapOf = (dogMeters: number, layout: TrackLayout): number => Math.floor(dogMeters / layout.lapMeters) + 1

export const lapsExpected = (rideMinutes: number): number => Math.max(1, Math.round(rideMinutes / track.minutesPerLap))

/** The main-road distance the Dog is level with, including partway along a Shortcut. */
export function mainEquivalent(state: TrackState): number {
  const lane = state.lane
  if (!lane || lane.meters < 0) return state.dogMeters
  return lane.entryAbs + (lane.exitAbs - lane.entryAbs) * Math.min(1, lane.meters / lane.lengthMeters)
}

export const rivalMeters = (state: TrackState, s: ChallengeState): number =>
  mainEquivalent(state) + (s.rivalDist - s.dogDist) * track.gapScale

type Corner = { index: number; entryAbs: number; exitAbs: number; lengthMeters: number }

/** The first Shortcut corner whose entry is still ahead of the Dog. */
function nextCorner(layout: TrackLayout, dogMeters: number): Corner | null {
  const lap = Math.floor(dogMeters / layout.lapMeters) * layout.lapMeters
  let best: Corner | null = null
  for (const base of [lap, lap + layout.lapMeters]) {
    for (const [index, c] of layout.shortcuts.entries()) {
      const entryAbs = base + c.entryMeters
      if (entryAbs <= dogMeters || (best && best.entryAbs <= entryAbs)) continue
      const exitAbs = base + (c.exitMeters >= c.entryMeters ? c.exitMeters : c.exitMeters + layout.lapMeters)
      best = { index, entryAbs, exitAbs, lengthMeters: c.lengthMeters }
    }
  }
  return best
}

/**
 * Opens a Shortcut as the Dog nears a Shortcut corner, while the Rig's budget lasts.
 * The window closes when the Dog reaches the entry, or after the sim's usual window.
 */
export function offerShortcut(
  s: ChallengeState, state: TrackState, layout: TrackLayout, budget: number, metersPerSecond: number, random: () => number,
): { s: ChallengeState; state: TrackState } {
  const open = openShortcut(s)
  if (open !== null && state.offered && !state.lane && state.dogMeters >= state.offered.entryAbs) {
    // The Dog rode past the entry before the window ran out: the corner is gone, so is the Shortcut.
    const shortcuts = s.shortcuts.map((spot, i) => (i === open ? { ...spot, closesAt: s.t } : spot))
    return { s: { ...s, shortcuts }, state }
  }
  if (s.shortcuts.length >= budget || state.lane || onShortcut(s) || openShortcut(s) !== null) return { s, state }
  const corner = nextCorner(layout, state.dogMeters)
  if (!corner || metersPerSecond <= 0) return { s, state }
  if (state.offered && state.offered.entryAbs === corner.entryAbs) return { s, state }
  const distance = corner.entryAbs - state.dogMeters
  if (distance > metersPerSecond * sim.shortcutWindow) return { s, state }
  if (distance < metersPerSecond * track.reactSeconds) return { s, state }
  const spot = {
    opensAt: s.t,
    closesAt: s.t + Math.min(sim.shortcutWindow, distance / metersPerSecond),
    duration: sim.shortcutMin + random() * (sim.shortcutMax - sim.shortcutMin),
  }
  return { s: { ...s, shortcuts: [...s.shortcuts, spot] }, state: { ...state, offered: corner } }
}

/** Moves the Dog onto, along and off the offered Shortcut, following the sim's Shortcut timing. */
export function syncLane(state: TrackState, s: ChallengeState): TrackState {
  if (state.lane && !onShortcut(s)) return leaveLane(state)
  if (!onShortcut(s) || !s.active || (!state.lane && !state.offered)) return state
  const lane = state.lane ?? enterLane(state, s)
  const approach = Math.max(0, lane.entryAbs - lane.takenAtMeters)
  const along = (Math.min(1, Math.max(0, (s.t - lane.startT) / lane.duration))) * (approach + lane.lengthMeters)
  const meters = along - approach
  return { ...state, dogMeters: meters < 0 ? lane.takenAtMeters + along : Math.max(state.dogMeters, lane.entryAbs), lane: { ...lane, meters } }
}

function enterLane(state: TrackState, s: ChallengeState): Lane {
  const corner = state.offered!
  const duration = s.shortcuts[s.active!.index]!.duration
  return {
    index: corner.index,
    entryAbs: corner.entryAbs,
    exitAbs: corner.exitAbs,
    lengthMeters: corner.lengthMeters,
    takenAtMeters: state.dogMeters,
    startT: s.active!.until - duration,
    duration,
    meters: 0,
  }
}

/** Puts the Dog back on the main road at the Shortcut's exit, e.g. when a Challenge ends mid-Shortcut. */
export function leaveLane(state: TrackState): TrackState {
  if (!state.lane) return state
  return { ...state, dogMeters: Math.max(state.dogMeters, state.lane.exitAbs), lane: null }
}

export type ShortcutView = { shortcut: 'none' | 'open' | 'riding'; index: number; remainingS: number }

/** What the race view should show for Shortcuts right now. `index` is the Shortcut corner, or -1. */
export function shortcutView(s: ChallengeState | null, state: TrackState): ShortcutView {
  if (s && state.lane && onShortcut(s) && s.active) return { shortcut: 'riding', index: state.lane.index, remainingS: s.active.until - s.t }
  const open = s ? openShortcut(s) : null
  if (s && open !== null && state.offered) return { shortcut: 'open', index: state.offered.index, remainingS: s.shortcuts[open]!.closesAt - s.t }
  return { shortcut: 'none', index: -1, remainingS: 0 }
}
