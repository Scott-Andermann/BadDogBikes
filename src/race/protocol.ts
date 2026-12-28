// Messages between the Ride screen and the race renderer (Unity), as versioned JSON strings.
import bosses from './bosses.json'
import type { PlannedRival } from '../app/ridePlan'
import { item, type Slot } from '../progression/catalog'
import type { Rig } from '../progression/rig'
import type { RouteState } from '../route/routeSim'
import type { SpillKind } from '../route/spill'
import { trapSigns, type TrapSign, type TrapState } from '../route/speedTraps'
import type { TrackId } from './layouts'
import type { FrameWindow } from './raceMeter'

export type RacePhase = 'warmup' | 'challenge' | 'recovery' | 'cooldown' | 'race'
export type RivalRig = { dog: string; bike: string; head: string | null; tint: string }
export type RigPart = { id: string; color: string } | null

/** A Region track, or a Route by its id. */
export type RaceTrackId = TrackId | `route-${string}`

export type RigMsg = {
  v: 2
  type: 'rig'
  /** The first rig message of a Ride or Race, before its first frame. */
  startsRide?: true
  track: RaceTrackId
  dog: RigPart
  bike: RigPart
  head: RigPart
  neck: RigPart
  trail: RigPart
  /** Everyone else on the road, in the same order as each frame's rivals. */
  rivals: { dog: RigPart; bike: RigPart; head: RigPart; tint: string }[]
  /** Builds a faded copy of the Dog's Rig, for frames with a ghost. */
  ghost?: true
  /** Asks Unity to report its frame times, in the Race test mode. */
  measure?: true
  /** Share of the posted corner speeds the rider is allowed, for the numbers on the Speed Trap banners. */
  corner: number
}

/** A Spill for Unity to draw, with the seconds since it began. Left out while riding. */
export type SpillFrame = {
  spill?: SpillKind
  spillAge?: number
  spillRepair?: number
  spillTrap?: number
}
// Trap number starts at 1 and counts across laps. Unity reads 0 if an older app omits it.
export const spillFrame = ({ spill }: TrapState): SpillFrame =>
  spill
    ? {
        spill: spill.kind,
        spillAge: spill.age,
        spillRepair: spill.repair,
        spillTrap: spill.trapIndex + 1,
      }
    : {}

export type RivalFrame = {
  meters: number
  cadence: number
  wide: boolean
  lateral?: number
  /** Share of air drag the Draft saves this rider; left out or 0 when not drafting. */
  draft?: number
} & SpillFrame

export type FrameMsg = {
  v: 2
  type: 'frame'
  phase: RacePhase
  /** Ride-clock time, in real seconds, when these positions were true. Left out by screens with their own timer. */
  at?: number
  /** Main-road distance since the Ride began; Unity works out where that falls on a Shortcut being ridden. */
  dogMeters: number
  hasLateral?: boolean
  /** Meters right of the road center, set by the Race sim when using two files. */
  lateral?: number
  rivals: RivalFrame[]
  /** Race mode: everyone shares the Dog's line at their true distance. Otherwise the one Rival rides beside it. */
  inLine: boolean
  /** Out of the line and passing, in Race mode. */
  wide: boolean
  /** Share of air drag the Draft saves the Dog; left out or 0 when not drafting. */
  draft?: number
  hasFinish?: boolean
  /** Projected finish on the same absolute main-road distance scale as dogMeters. */
  finishMeters?: number
  finishShortcutIndex?: number
  /** A Time Trial's ghost, on the same distance scale as dogMeters. Drawn faded; nothing else reacts to it. */
  hasGhost?: true
  ghostMeters?: number
  cadence: number
  /** Power relative to the Plan, or to FTP on a Route and in a Race; 1 = on target. */
  effort: number
  shortcut: 'none' | 'open' | 'riding'
  /** Shortcut corner index in the track layout, or -1. */
  shortcutIndex: number
  /** Lit Speed Trap banners on a Route Ride. The others stay unlit. */
  traps?: TrapSign[]
  reducedMotion: boolean
} & SpillFrame

/** Shows the Rig on the menu stage, until the next rig or frame message starts a race. */
export type StageMsg = {
  v: 2
  type: 'stage'
  dog: RigPart
  bike: RigPart
  head: RigPart
  neck: RigPart
  trail: RigPart
  /** The part to look at; 'dog' shows the whole Rig. */
  focus: Slot
  /** Degrees the player turned the Dog. */
  yaw: number
  /** Share of the view covered by labels at the top and bottom, 0 to 1; the Rig is framed between them. */
  top: number
  bottom: number
  /** The signature move to play, and a count that plays it whenever it changes. */
  signature: string
  move: number
  reducedMotion: boolean
}

export type ToUnity = RigMsg | FrameMsg | StageMsg
export type FromUnity =
  | { type: 'ready' }
  | { type: 'mismatch' }
  | { type: 'error'; message: string }
  | ({ type: 'perf' } & FrameWindow)

const part = (id: string | null): RigPart => (id === null ? null : { id, color: item(id).color })

/** Who the Dog races: a Challenge's Rival or Boss, or the Ramp Test's Pacer. */
export type Opponent = PlannedRival | 'pacer'
export const pacerTint = '#F5F0FA'

export function rivalRig(c: Opponent): RivalRig {
  if (c === 'pacer') return { dog: 'greyhound', bike: 'paper-fixie', head: null, tint: pacerTint }
  return c.isBoss
    ? { ...bosses[c.bossType], tint: c.tint }
    : { dog: 'greyhound', bike: 'alley-cruiser', head: null, tint: c.tint }
}

const rigParts = (rig: Rig) => ({
  dog: part(rig.dog),
  bike: part(rig.bike),
  head: part(rig.head),
  neck: part(rig.neck),
  trail: part(rig.trail),
})

export const stageMessage = (
  rig: Rig,
  view: Pick<StageMsg, 'focus' | 'yaw' | 'top' | 'bottom' | 'move' | 'reducedMotion'>,
): StageMsg => ({ v: 2, type: 'stage', ...rigParts(rig), signature: rig.move, ...view })

export function rigMessage(track: RaceTrackId, rig: Rig, rivals: RivalRig[], corner = 1): RigMsg {
  return {
    v: 2,
    type: 'rig',
    track,
    ...rigParts(rig),
    rivals: rivals.map((r) => ({
      dog: part(r.dog),
      bike: part(r.bike),
      head: part(r.head),
      tint: r.tint,
    })),
    corner,
  }
}

/** The one Rival beside the Dog in a Ride, or nobody. */
export const besideRival = (
  meters: number | null,
): Pick<FrameMsg, 'rivals' | 'inLine' | 'wide'> => ({
  rivals: meters === null ? [] : [{ meters, cadence: 88, wide: false }],
  inLine: false,
  wide: false,
})

/** What Unity draws on a Route Ride: the simulated distance, with no rival, Plan or Shortcuts. */
export const routeFrame = (
  s: RouteState,
  reducedMotion: boolean,
  paused = false,
  ghostMeters: number | null = null,
): FrameMsg => ({
  v: 2,
  type: 'frame',
  phase: 'challenge',
  dogMeters: s.meters,
  ...besideRival(null),
  cadence: paused ? 0 : s.cadence,
  effort: paused ? 0 : s.power / s.ftp,
  shortcut: 'none',
  shortcutIndex: -1,
  traps: trapSigns(s),
  ...spillFrame(s.traps),
  reducedMotion,
  ...(ghostMeters !== null && { hasGhost: true as const, ghostMeters }),
})

export const encode = (m: ToUnity): string => JSON.stringify(m)

export function decode(raw: string): FromUnity | null {
  try {
    const m = JSON.parse(raw)
    if (!m || typeof m.v !== 'number') return null
    if (m.v !== 2) return { type: 'mismatch' }
    if (m.type === 'ready') return { type: 'ready' }
    if (m.type === 'error') return { type: 'error', message: String(m.message ?? '') }
    if (m.type === 'perf')
      return {
        type: 'perf',
        frames: m.frames,
        seconds: m.seconds,
        late: m.late,
        slow: m.slow,
        worstMs: m.worstMs,
      }
    return null
  } catch {
    return null
  }
}
