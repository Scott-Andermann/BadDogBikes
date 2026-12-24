// Approximate road physics for a Race. Effort is a share of the rider's FTP, so every rider laps at the same
// pace for the same effort. Distances are track meters, which are drawn larger than life like the riders are.

const road = {
  ftpWatts: 250, // reference rider, not the real one
  rolling: 0.004 * 83 * 9.81,
  drag: 0.5 * 1.2 * 0.32,
  drivetrain: 0.976,
} as const

/** Track speed at FTP, alone, in meters per second. Matches `track.metersPerSecond`. */
export const ftpSpeed = 14

export const drafting = {
  /** Distance between two riders, middle to middle, when one sits on the other's wheel. */
  wheel: 3.4,
  /** The draft is full up to here and gone at `reach`. */
  full: 3.7,
  reach: 13.2,
  /** Share of air drag saved behind one rider, and behind two or more in line. */
  saving: 0.3,
  lineSaving: 0.38,
} as const

const watts = (v: number, drag: number) =>
  ((road.rolling + road.drag * drag * v * v) * v) / road.drivetrain

/** Real-world speed for watts, by bisection: the curve only ever rises. */
function realSpeed(power: number, drag: number): number {
  if (power <= 0) return 0
  let low = 0,
    high = 40
  for (let i = 0; i < 26; i++) {
    const mid = (low + high) / 2
    if (watts(mid, drag) < power) low = mid
    else high = mid
  }
  return (low + high) / 2
}

const scale = ftpSpeed / realSpeed(road.ftpWatts, 1)

/** A track speed as the road speed it stands for, in km/h. */
export const realKmh = (speed: number): number => (speed / scale) * 3.6

/** Steady track speed for an effort. `drag` is the share of air drag left: 1 alone, less in a draft. */
export const speedAt = (effort: number, drag = 1): number =>
  realSpeed(effort * road.ftpWatts, drag) * scale

/** The effort it takes to hold a track speed. */
export const effortFor = (speed: number, drag = 1): number =>
  watts(speed / scale, drag) / road.ftpWatts

/** Share of air drag saved `gap` track meters behind a rider, with `wheels` riders in line ahead. */
export function draftSaving(
  gap: number,
  wheels: number,
  reach: number = drafting.reach,
  { saving, lineSaving }: { saving: number; lineSaving: number } = drafting,
): number {
  const most = wheels >= 2 ? lineSaving : saving
  return most * Math.min(1, Math.max(0, (reach - gap) / (reach - drafting.full)))
}
