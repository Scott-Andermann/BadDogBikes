import blueHour from '../../assets/runtime/track-blue-hour/v1/layout.json'
import furnace from '../../assets/runtime/track-furnace/v4/layout.json'
import violetHeights from '../../assets/runtime/track-violet-heights/v1/layout.json'
import type { TrackLayout } from './trackProgress'

/** Must match the track names in Unity's ArtSync and RaceTheme. */
export type TrackId = 'furnace' | 'blue-hour' | 'violet-heights'

/** Lap length and Shortcut corners per track, written by each track's build script. */
export const layouts: Record<TrackId, TrackLayout> = {
  furnace,
  'blue-hour': blueHour,
  'violet-heights': violetHeights,
}
