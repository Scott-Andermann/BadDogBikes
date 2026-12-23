// Every balance number for Rigs, Rep, Chain and Club Ranks lives here.
export const tuning = {
  /** Every stat runs from 0 to here. */
  statMax: 10,
  /** Every rider starts here in each stat, so an item's penalty always costs something. */
  statBase: 3,
  /** What each stat is worth in a Race, at level 0 and at `statMax`. */
  traits: {
    corner: [1, 1.1],
    brakeSlope: [0.1, 0.15],
    cardSeconds: [60, 40],
    drag: [1, 0.9],
    saving: [0.3, 0.36],
    lineSaving: [0.38, 0.45],
    wake: [1, 0.6],
  },

  baseShortcuts: 1,

  repByGrade: { Grey: 10, Cyan: 25, Magenta: 50, Gold: 100 },
  streakMultiplierStep: 0.1,
  streakMultiplierCap: 2,
  streakMultiplierCapRaised: 2.5,
  repPerMinute: 2,
  /** Challenge Rep per Plan minute for a Ride with every Challenge passed, in any Region. */
  challengeRepPerMinute: 7,
  ridingRepPerk: 1.5,
  lossRepPerk: 2,
  lastChallengePerk: 2,
  bossRepPerDepth: 200,
  /** Second place matches an all-pass Ride with a Depth 1 Boss win at this duration. */
  raceRepBenchmarkMinutes: 45,
  /** Race Rep relative to second place, in finishing order. Every later place pays the same as the last one here. */
  racePlaceMultiplier: [1.5, 1, 0.625, 0.25],
  /** Extra share of place Rep for each difficulty level above the starting one. */
  raceRepPerDifficultyStep: 0.1,
  chainRepPerDay: 25,
  chainRepCap: 250,
  routeRepPerKm: 5,
  routeRepPerClimbMeter: 0.5,
  routeBestRep: 50,

  chainQualifyingMinutes: 20,
  /** Ride days a week that keep the Chain; the rider picks. */
  chainGoal: { min: 1, max: 7, initial: 3 },

  /** The Depth that earns a bonus Offer, and in every Region asks for a fresh FTP test. */
  depthGoal: 8,

  rankRepFactor: 250,
  maxTieredRank: 20,
  legendRepStep: 15_000,
  moveOfferEvery: 5,
  offerSize: 3,
} as const
