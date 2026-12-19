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
  /** The power term divides by at least this speed, in m/s, so a standing start works. */
  minPowerSpeed: 2,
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
} as const
