import { ftpLimits } from '../game/rampTest'
import { buildRide, creditedMinutes, rideDurations, type RideType } from './ridePlan'

const base = {
  type: 'Threshold' as RideType,
  minutes: 30,
  depth: 1,
  ftp: 200,
  seed: 0,
  demo: false,
}
const challengeWatts = (ride: ReturnType<typeof buildRide>) =>
  ride.plan.phases.filter((p) => p.kind === 'challenge').map((p) => p.targetWatts)
const minutes = (ms: number) => ms / 60_000

const choices = (Object.keys(rideDurations) as RideType[]).flatMap((type) =>
  rideDurations[type].map((m) => [type, m] as const),
)

it.each(choices)(
  '%s for %i min can be ridden at any FTP the app accepts, ending in one Boss',
  (type, length) => {
    for (const ftp of [ftpLimits.min, ftpLimits.max])
      for (const seed of [0, 1, 2]) {
        const ride = buildRide({ ...base, type, minutes: length, ftp, seed })
        expect(minutes(ride.plan.phases.reduce((sum, p) => sum + p.durationMs, 0))).toBe(length)
        expect(ride.rivals).toHaveLength(challengeWatts(ride).length)
        expect(ride.rivals.map((r) => r.isBoss)).toEqual(
          ride.rivals.map((_, i) => i === ride.rivals.length - 1),
        )
      }
  },
)

it('a demo is the same Ride with short phases', () => {
  const full = buildRide(base)
  const demo = buildRide({ ...base, demo: true })
  expect(challengeWatts(full)).toEqual([184, 204])
  expect(challengeWatts(demo)).toEqual([184, 204])
  expect(demo.rivals).toEqual(full.rivals)
  expect(demo.plan.phases.map((p) => p.durationMs / 1000)).toEqual([4, 60, 15, 60, 3])
})

it('a demo earns the minutes of the Ride it stands in for', () => {
  const demo = buildRide({ ...base, demo: true })
  // Warm-up 6, Challenge 11.9, Recovery 3, Challenge 5.1, cool-down 4.
  expect([0, 4, 34, 64, 142].map((s) => creditedMinutes(demo, s * 1000))).toEqual([
    0, 6, 11.95, 17.9, 30,
  ])
  expect(creditedMinutes(buildRide(base), 754_000)).toBeCloseTo(754 / 60)
})

it('a demo Ride credits the same Plan the preview shows', () => {
  const input = { type: 'VO2 Max', minutes: 60, depth: 3, ftp: 240, seed: 5 } as const
  expect(buildRide({ ...input, demo: true }).credited).toEqual(
    buildRide({ ...input, demo: false }).credited,
  )
})
