// Messages between the Ride screen and the race renderer (Unity), as versioned JSON strings.
import type { PlannedChallenge } from '../app/ridePlan'
import { item } from '../progression/catalog'
import type { Rig } from '../progression/rig'
import type { TrackId } from './layouts'

export type RacePhase = 'warmup' | 'challenge' | 'recovery' | 'cooldown' | 'race'
export type RivalRig = { dog: string; bike: string; tint: string }
export type RigPart = { id: string; color: string } | null

export type RigMsg = {
  v: 2
  type: 'rig'
  track: TrackId
  dog: RigPart
  bike: RigPart
  head: RigPart
  neck: RigPart
  trail: RigPart
  /** Everyone else on the road, in the same order as each frame's rivals. */
  rivals: { dog: RigPart; bike: RigPart; tint: string }[]
}

export type RivalFrame = { meters: number; cadence: number; wide: boolean }

export type FrameMsg = {
  v: 2
  type: 'frame'
  phase: RacePhase
  /** Main-road distance since the Ride began; Unity works out where that falls on a Shortcut being ridden. */
  dogMeters: number
  rivals: RivalFrame[]
  /** Race mode: everyone shares the Dog's line at their true distance. Otherwise the one Rival rides beside it. */
  inLine: boolean
  /** Out of the line and passing, in Race mode. */
  wide: boolean
  cadence: number
  /** Power relative to the Plan; 1 = on target. */
  effort: number
  shortcut: 'none' | 'open' | 'riding'
  /** Shortcut corner index in the track layout, or -1. */
  shortcutIndex: number
  reducedMotion: boolean
}

export type FromUnity = { type: 'ready' } | { type: 'error'; message: string }

const part = (id: string | null): RigPart => (id === null ? null : { id, color: item(id).color })

export function rivalRig(c: PlannedChallenge): RivalRig {
  return c.isBoss
    ? { dog: 'husky', bike: 'furnace-track', tint: c.tint }
    : { dog: 'greyhound', bike: 'alley-cruiser', tint: c.tint }
}

export function rigMessage(track: TrackId, rig: Rig, rivals: RivalRig[]): RigMsg {
  return {
    v: 2,
    type: 'rig',
    track,
    dog: part(rig.dog),
    bike: part(rig.bike),
    head: part(rig.head),
    neck: part(rig.neck),
    trail: part(rig.trail),
    rivals: rivals.map((r) => ({ dog: part(r.dog), bike: part(r.bike), tint: r.tint })),
  }
}

export const encode = (m: RigMsg | FrameMsg): string => JSON.stringify(m)

export function decode(raw: string): FromUnity | null {
  try {
    const m = JSON.parse(raw)
    if (!m || m.v !== 2) return null
    if (m.type === 'ready') return { type: 'ready' }
    if (m.type === 'error') return { type: 'error', message: String(m.message ?? '') }
    return null
  } catch {
    return null
  }
}
