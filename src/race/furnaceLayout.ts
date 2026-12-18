import type { TrackLayout } from './trackProgress'

/**
 * Furnace District loop: lap length and Shortcut corners, in meters along the main road from the
 * start/finish line. Copied from assets/runtime/track-furnace/v3/racing-line.json, which Unity uses.
 */
export const furnaceLayout: TrackLayout = {
  lapMeters: 496.10,
  shortcuts: [
    { id: 'slag-bridge', entryMeters: 93.00, exitMeters: 180.54, lengthMeters: 77.55 },
    { id: 'pipe-climb', entryMeters: 183.54, exitMeters: 248.81, lengthMeters: 56.30 },
    { id: 'foundry-ramp', entryMeters: 375.32, exitMeters: 434.69, lengthMeters: 51.71 },
  ],
}
