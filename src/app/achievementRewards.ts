// The one place that pays for Achievements: for a Ride as it ends, and once for the Rides saved before there were any.
import {
  achievement,
  countRide,
  entryFacts,
  freshAchievements,
  type AchievementId,
  type Moment,
  type RideFacts,
} from './achievements'
import { grantRep, type Earnings, type Profile } from './profile'
import type { RideEntry } from './rideHistory'

const repFor = (ids: readonly AchievementId[]) =>
  ids.reduce((sum, id) => sum + achievement(id).rep, 0)

/** `profile` and `report` are as the Ride left them. Nothing is counted until past Rides are: this Ride is then one of them. */
export function rewardAchievements<E extends Earnings>(
  profile: Profile,
  report: E,
  facts: RideFacts,
): { profile: Profile; report: E } {
  if (!profile.achievements) return { profile, report }
  const { achievements, earned } = countRide(profile.achievements, facts)
  if (earned.length === 0) return { profile: { ...profile, achievements }, report }
  const bonus = repFor(earned)
  const paid = grantRep(profile, bonus)
  return {
    profile: { ...paid, achievements },
    report: {
      ...report,
      rep: { ...report.rep, achievementRep: bonus, total: report.rep.total + bonus },
      repAfter: paid.rep,
      newOffers: [...report.newOffers, ...paid.pendingOffers.slice(profile.pendingOffers.length)],
      achievements: earned,
    },
  }
}

export const momentOf = (
  profile: Profile,
  report: Earnings,
  day: string,
  atMs = Date.now(),
): Moment => ({ atMs, day, chain: report.chainAfter, depths: profile.depths })

/** Counts the saved Rides, oldest first. Does nothing the second time. */
export function countPastRides(profile: Profile, rides: readonly RideEntry[]): Profile {
  if (profile.achievements) return profile
  let achievements = freshAchievements()
  for (const entry of [...rides].sort((a, b) => a.finishedAtMs - b.finishedAtMs)) {
    try {
      achievements = countRide(achievements, entryFacts(entry)).achievements
    } catch {
      // One damaged Ride must not cost the rider the others.
    }
  }
  const ids = achievements.unlocked.map(({ id }) => id)
  return {
    ...(ids.length > 0 ? grantRep(profile, repFor(ids)) : profile),
    achievements: { ...achievements, fromPast: ids.length },
  }
}
