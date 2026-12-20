// Every balance number for Rigs, Rep, Chain and Club Ranks lives here.
export const tuning = {
  statMax: 10,
  burstPerPoint: 0.05,
  baseShortcuts: 1,
  lungsPerExtraShortcut: 4,
  gritPerShield: 5,
  noseChancePerPoint: 0.03,
  hustlePerPoint: 0.02,

  repByGrade: { Grey: 10, Cyan: 25, Magenta: 50, Gold: 100 },
  streakMultiplierStep: 0.1,
  streakMultiplierCap: 2,
  streakMultiplierCapRaised: 2.5,
  repPerMinute: 2,
  ridingRepPerk: 1.5,
  lossRepPerk: 2,
  lastChallengePerk: 2,
  bossRepPerDepth: 200,
  /** Race Rep per lap for 1st, 2nd, 3rd and 4th. */
  raceRepPerLap: [60, 40, 25, 10],
  /** A shorter lap pays its share of `raceRepPerLap`; every Region track is at least this long. */
  raceLapMeters: 7900,
  chainRepPerDay: 25,
  chainRepCap: 250,
  routeRepPerKm: 5,
  routeRepPerClimbMeter: 0.5,
  routeBestRep: 50,

  chainQualifyingMinutes: 20,
  chainRestDaysAllowed: 1,

  rankRepFactor: 250,
  maxTieredRank: 20,
  legendRepStep: 15_000,
  dogOfferEvery: 5,
  offerSize: 3,
} as const
