// Messages between the Ride screen and the race renderer (Unity), as versioned JSON strings.
import type { PlannedChallenge } from '../app/ridePlan'
import { item } from '../progression/catalog'
import type { Rig } from '../progression/rig'
import type { TrackId } from './layouts'

export type RacePhase = 'warmup' | 'challenge' | 'recovery' | 'cooldown'
export type RigPart = { id: string; color: string } | null

export type RigMsg = {
  v: 1
  type: 'rig'
  track: TrackId
  dog: RigPart
  bike: RigPart
  head: RigPart
  neck: RigPart
  trail: RigPart
  rival: { dog: RigPart; bike: RigPart; tint: string } | null
}

export type FrameMsg = {
  v: 1
  type: 'frame'
  phase: RacePhase
  /** Main-road distance since the Ride began; Unity works out where that falls on a Shortcut being ridden. */
  dogMeters: number
  rivalMeters: number | null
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

/** Who the Dog races: a Challenge's Rival or Boss, or the Ramp Test's Pacer. */
export type Opponent = Pick<PlannedChallenge, 'isBoss' | 'tint'> | 'pacer'
export const pacerTint = '#F5F0FA'

export function rivalRig(c: Opponent): { dog: string; bike: string; tint: string } {
  if (c === 'pacer') return { dog: 'greyhound', bike: 'paper-fixie', tint: pacerTint }
  return c.isBoss
    ? { dog: 'husky', bike: 'furnace-track', tint: c.tint }
    : { dog: 'greyhound', bike: 'alley-cruiser', tint: c.tint }
}

export function rigMessage(track: TrackId, rig: Rig, rival: Opponent | null): RigMsg {
  const r = rival && rivalRig(rival)
  return {
    v: 1,
    type: 'rig',
    track,
    dog: part(rig.dog),
    bike: part(rig.bike),
    head: part(rig.head),
    neck: part(rig.neck),
    trail: part(rig.trail),
    rival: r ? { dog: part(r.dog), bike: part(r.bike), tint: r.tint } : null,
  }
}

export const encode = (m: RigMsg | FrameMsg): string => JSON.stringify(m)

export function decode(raw: string): FromUnity | null {
  try {
    const m = JSON.parse(raw)
    if (!m || m.v !== 1) return null
    if (m.type === 'ready') return { type: 'ready' }
    if (m.type === 'error') return { type: 'error', message: String(m.message ?? '') }
    return null
  } catch {
    return null
  }
}
