// Frame rate, sim and bridge cost of a Race, for comparing field sizes on a phone (docs/race-field-size.md).

/** The hidden test mode. Set EXPO_PUBLIC_RACE_LAB=1 when bundling; riders' builds leave it out. */
export const raceLab = process.env.EXPO_PUBLIC_RACE_LAB === '1'

/** About a second of frames, counted in Unity. `late` frames took over 20 ms and `slow` ones over 33 ms. */
export type FrameWindow = {
  frames: number
  seconds: number
  late: number
  slow: number
  worstMs: number
}

/** The frame rate a field size has to hold on a phone (#41, #78). */
const leastFps = 58

function cost() {
  let total = 0,
    count = 0,
    worst = 0
  return {
    add(ms: number) {
      total += ms
      count++
      worst = Math.max(worst, ms)
    },
    mean: () => (count ? total / count : 0),
    worst: () => worst,
  }
}

export function createRaceMeter() {
  const sim = cost(),
    bridge = cost(),
    size = cost()
  const all: FrameWindow = { frames: 0, seconds: 0, late: 0, slow: 0, worstMs: 0 }
  return {
    /** One step of the sim. */
    sim: (ms: number) => sim.add(ms),
    /** One frame message handed to Unity. */
    bridge(ms: number, bytes: number) {
      bridge.add(ms)
      size.add(bytes)
    },
    unity(w: FrameWindow) {
      all.frames += w.frames
      all.seconds += w.seconds
      all.late += w.late
      all.slow += w.slow
      all.worstMs = Math.max(all.worstMs, w.worstMs)
    },
    summary() {
      const fps = all.seconds > 0 ? all.frames / all.seconds : 0
      return {
        ...all,
        fps,
        passes: fps >= leastFps && all.slow === 0,
        simMs: sim.mean(),
        simWorstMs: sim.worst(),
        bridgeMs: bridge.mean(),
        bridgeWorstMs: bridge.worst(),
        bytes: size.mean(),
      }
    },
  }
}

export type RaceMeter = ReturnType<typeof createRaceMeter>
