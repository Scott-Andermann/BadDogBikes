// Every number a Route Ride uses. Speed comes from watts, mass, slope and drag (ADR 0007).
export const routeTuning = {
  gravity: 9.81,
  /** Share of the rider's watts that reach the wheel. */
  efficiency: 0.97,
  rollingResistance: 0.005,
  airDensity: 1.225,
  /** Drag area, in m². */
  dragArea: 0.32,
  bikeKg: 8,
  maxKmh: 80,
  /** Limit the power term near zero speed and cap standing-start acceleration. */
  minPowerSpeed: 0.35,
  maxAcceleration: 2.5,
  /** Share of FTP the simulated rider holds while pedaling, and while pushing with fresh legs. */
  pedalFtp: 0.75,
  pushFtp: 1.15,
  /** Seconds of full pushing the simulated legs last, and how long they take to come back. */
  pushSeconds: 20,
  pushRecovery: 40,
  /** Legs below this share of fresh push less than their full raise. */
  pushFullLegs: 0.2,
  responseSeconds: 0.8,
  pedalCadence: 90,
  pushCadence: 98,
  idleCadence: 45,
  /** A longer step is ridden in slices no longer than this. */
  maxSliceSeconds: 0.1,

  /** Speed Traps. The warning comes this many seconds before a zone, and covers at least `warnMinMeters`. */
  warnSeconds: 5,
  warnMinMeters: 50,
  /** Seconds for the trainer's brake to reach full. */
  brakeRampSeconds: 1.5,
  /** Extra slowing at full brake, in m/s², on top of cancelling any descent. */
  brakeDecel: 1.8,
  /** Pedaling at this share of FTP or more cancels the brake. */
  brakeFreeFtp: 0.5,
  /** A result stays on screen at least this long, in seconds. */
  resultSeconds: 2.5,
  toleranceKmh: 1,
  penaltyBase: 2,
  penaltyPerKmh: 0.5,
  penaltyMax: 10,
} as const
