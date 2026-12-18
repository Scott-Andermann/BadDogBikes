import type { TrackLayout } from './trackProgress'

/**
 * Furnace District loop: lap length and Shortcut corners, in meters along the main road from the
 * start/finish line. Must match assets/runtime/track-furnace/<rev>/racing-line.json used by Unity.
 */
export const furnaceLayout: TrackLayout = {
  lapMeters: 496.1,
  shortcuts: [{ id: 'slag-bridge', entryMeters: 93, exitMeters: 180.54, lengthMeters: 77.55 }],
}
