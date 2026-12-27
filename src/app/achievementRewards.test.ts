import { rankForRep } from '../progression/club'
import { raceFacts } from './achievements'
import { countPastRides, momentOf, rewardAchievements } from './achievementRewards'
import { parseEntry, parseProfile } from './backupSchema'
import { applyRace, newProfile, restoreProfile, type Profile, type RaceResult } from './profile'
import { raceEntry } from './rideHistory'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const day = '2026-12-16'
const noon = new Date(`${day}T12:00`).getTime()
const race: RaceResult = {
  track: 'route-crit',
  laps: 1,
  lapMeters: 1836,
  finished: true,
  place: 1,
  seconds: 300,
  warmupSeconds: 0,
  cardsEnabled: false,
  cardsPlayed: 0,
  difficulty: 10,
  standings: [
    { name: 'You', you: true, seconds: 300, meters: 1836 },
    { name: 'Rex', you: false, seconds: 310, meters: 1836 },
  ],
  trainerActiveSeconds: 300,
  virtualDistanceMeters: 1836,
  traps: [{ index: 0, cleared: false, spill: 'wipeout', speedKmh: 50, at: 9 }],
}
// Off the Leash 100, Best in Show 250, Big Bad Wolf 1,000, Turn One Hero 100, Rubber Side Up 100, Falling With Style 250.
const bonus = 1800
function finish(profile: Profile) {
  const { profile: next, report } = applyRace(profile, race, day)
  return {
    plain: report,
    ...rewardAchievements(next, report, raceFacts(race, momentOf(next, report, day, noon))),
  }
}
const waiting: Profile = { ...newProfile(), achievements: null }
const saved = (atMs: number) => raceEntry(race, applyRace(newProfile(), race, day).report, atMs)

it('pays with the Ride: the total, the Rank and its Offers all include the bonus', () => {
  const { plain, profile, report } = finish(newProfile())
  expect(report.rep).toMatchObject({ achievementRep: bonus, total: plain.rep.total + bonus })
  expect(profile.rep).toBe(report.repAfter)
  expect(report.repAfter).toBe(plain.repAfter + bonus)
  const ranks = rankForRep(report.repAfter) - 1
  expect(ranks).toBeGreaterThan(rankForRep(plain.repAfter) - 1)
  expect(report.newOffers).toHaveLength(ranks)
  expect(profile.pendingOffers).toEqual(report.newOffers)
  const offered = profile.pendingOffers.flatMap((o) => o.itemIds)
  expect(new Set(offered).size).toBe(offered.length)
})

it('never pays for the same one again', () => {
  const again = finish(finish(newProfile()).profile)
  expect(again.report.achievements).toEqual(['two-a-day'])
  expect(again.report.rep.achievementRep).toBe(100)
})

it('counts past Rides once, with the days they were ridden, however they are listed', () => {
  const counted = countPastRides(waiting, [saved(noon + 86_400_000), saved(noon)])
  expect(counted.rep).toBe(bonus)
  expect(counted.achievements).toMatchObject({ fromPast: 6, tally: { rides: 2, raceWins: 2 } })
  expect(counted.achievements!.unlocked.every(({ atMs }) => atMs === noon)).toBe(true)
  expect(countPastRides(counted, [saved(noon)])).toBe(counted)
})

it('leaves a Ride that ends before past Rides are counted to be counted with them', () => {
  const { profile, report } = finish(waiting)
  expect(report.achievements).toBeUndefined()
  expect(countPastRides(profile, [saved(noon)]).rep).toBe(profile.rep + bonus)
})

it('starts a reset save from nothing, though its Rides are still there', () => {
  expect(countPastRides(newProfile(), [saved(noon)]).achievements!.unlocked).toEqual([])
})

describe('in storage and Backups', () => {
  const { profile, report } = finish(newProfile())
  const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

  it('comes back as it was, with the Ride that earned it', () => {
    expect(restoreProfile(copy(profile))).toEqual(profile)
    expect(parseProfile(copy(profile), 'profile')).toEqual(profile)
    const entry = raceEntry(race, report, noon)
    expect(parseEntry(copy(entry), 'ride')).toEqual(copy(entry))
  })

  it('counts an older save from its Rides', () => {
    const older: Partial<Profile> = copy(profile)
    delete older.achievements
    expect(restoreProfile(older).achievements).toBeNull()
    expect(parseProfile(older, 'profile').achievements).toBeNull()
  })

  it('leaves out Achievements it does not know, and refuses impossible totals', () => {
    const newer = copy(profile)
    newer.achievements!.unlocked.push(
      { id: 'from-the-future' as never, atMs: 1 },
      { id: 'flat', atMs: 2 },
      { id: 'flat', atMs: 3 },
    )
    expect(parseProfile(newer, 'profile').achievements!.unlocked).toEqual([
      ...profile.achievements!.unlocked,
      { id: 'flat', atMs: 2 },
    ])
    const forged = copy(profile)
    forged.achievements!.tally.rides = -1
    expect(() => parseProfile(forged, 'profile')).toThrow('profile.achievements.tally.rides')
  })
})
