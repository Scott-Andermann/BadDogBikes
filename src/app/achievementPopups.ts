// The pop-ups for new Achievements, shared by the Ride and the summary after it. Times are real time in ms.
import { createContext } from 'react'
import type { AchievementId } from './achievements'
import type { TrapSoundSettings } from './profile'

/** The whole pop-up, from the trophy popping in to folding away. */
export const popupMs = 5_600
/** Long enough to have read one that something then covered. */
const readMs = 2_000

export type AchievementPopups = ReturnType<typeof createAchievementPopups>

export function createAchievementPopups() {
  let queue: AchievementId[] = []
  let shownAt: number | null = null
  const offered = new Set<AchievementId>()
  const announced = new Set<AchievementId>()

  return {
    /** The Ride offers what a corner unlocked, and the summary everything the Ride did: each one still shows once. */
    offer(ids: readonly AchievementId[]) {
      for (const id of ids) {
        if (offered.has(id)) continue
        offered.add(id)
        queue.push(id)
      }
    },
    /** `blocked` while something more urgent is up. They take turns and wait as long as they must. */
    view(nowMs: number, blocked: boolean): AchievementId | null {
      if (shownAt !== null && nowMs - shownAt >= (blocked ? readMs : popupMs)) {
        queue = queue.slice(1)
        shownAt = null
      }
      if (blocked || queue.length === 0) {
        shownAt = null
        return null
      }
      shownAt ??= nowMs
      return queue[0]!
    },
    /** True the first time only, so moving on to the summary doesn't chime again. */
    announce(id: AchievementId): boolean {
      if (announced.has(id)) return false
      announced.add(id)
      return true
    },
    /** The rider left the summary, which listed them all. */
    drop() {
      queue = []
      shownAt = null
    },
    /** Another save is loaded, which may unlock the same ones again. */
    reset() {
      queue = []
      shownAt = null
      offered.clear()
      announced.clear()
    },
  }
}

/** One queue for the whole app, and how loud its chime is. */
export const AchievementPopupsContext = createContext<{
  popups: AchievementPopups
  sounds: TrapSoundSettings
}>({
  popups: createAchievementPopups(),
  sounds: { trapSounds: false, trapVolume: 1 },
})
