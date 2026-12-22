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

  /** Speed Traps. The warning comes this many seconds before the brake, and covers at least `warnMinMeters`. */
  warnSeconds: 5,
  warnMinMeters: 50,
  /** The countdown to the braking point starts this many seconds before it. */
  countdownSeconds: 5,
  /** Below this share of FTP the rider has stopped pedaling. */
  coastFtp: 0.15,
  /** A rider this far under the target can pedal again before the corner. */
  slowEnoughKmh: 2,
  /**
   * Braking matches what a KICKR CORE did in the wattsUp project's tests (ADR 0007), so a braking point that works on
   * the pads is one a trainer can meet. Seconds for the brake to reach full: measured 1.7 from write to watts, at the median.
   */
  brakeRampSeconds: 1.5,
  /** The brake starts where slowing at its full strength, after this many seconds, still reaches the target at the corner. */
  brakeReactSeconds: 2.5,
  /**
   * Slowing at full brake while coasting, in m/s², whatever the road does: the trainer's steepest slope replaces the
   * road's. Coasting measured 0.29 on a flat setting and 0.58 at 6%, which puts 15% at 1.0.
   */
  brakeDecel: 1,
  /** The same with no slope at all. A weaker brake lies on the line between the two. */
  coastDecel: 0.29,
  /**
   * A trainer brakes by simulating its steepest slope. Measured at the median, that reaches the wheel 1.7 s after it is
   * sent and lets go after 2.3 s, so both are sent early. The lead is 1.7 less the 0.75 the brake's own ramp costs.
   */
  wallLeadSeconds: 1,
  wallReleaseSeconds: 2.3,
  /** Pedaling at this share of FTP or more cancels the brake. */
  brakeFreeFtp: 0.5,
  /**
   * With the brake that waits for the rider (`easeOff`), easing below `brakeFreeFtp` puts it on. Only pushing this hard
   * takes it off again: the slope raises the watts of legs that keep turning, which must not count as pushing.
   */
  brakeLetGoFtp: 1,
  /** A result stays on screen at least this long, in seconds. */
  resultSeconds: 2.5,
  toleranceKmh: 1,

  /**
   * The chance of making a corner taken too fast: this just over the tolerance, then falling evenly to none at
   * `luckEndsKmh` over the target.
   */
  bestLuck: 0.85,
  luckEndsKmh: 16,

  /** Spills: the most km/h over the target for each kind. Anything faster also breaks the bike. */
  fishtailKmh: 6,
  spinoutKmh: 12,
  wipeoutKmh: 20,
  /** Every Spill leaves less speed than braking would have: a share of the target, or this many m/s. */
  fishtailKeeps: 0.6,
  spinoutSpeed: 1.5,
  /** How long each one slides, and then stays down before riding on or starting the repair. SpillMoves.cs uses the same times. */
  spillSeconds: {
    fishtail: { slide: 1, down: 0 },
    spinout: { slide: 1.8, down: 0.6 },
    wipeout: { slide: 1.5, down: 4 },
    flat: { slide: 1.5, down: 1.5 },
    chain: { slide: 1.5, down: 1.5 },
  },
  /** A flat tire or dropped chain takes this long to fix, off the pedals. */
  repairSeconds: 15,
} as const
