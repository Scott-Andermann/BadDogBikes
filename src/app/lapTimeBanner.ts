import { clock } from '../racing/raceDisplay'

export type LapTimeDisplay = 'all' | 'personalBest' | 'off'

export function visibleLapTime(
  mode: LapTimeDisplay,
  times: readonly number[],
  courseBest: number | null | undefined,
): number | undefined {
  const latest = times.at(-1)
  if (latest === undefined || mode === 'off') return
  if (mode === 'all') return latest
  // Undefined means the saved record is still unknown. Null means there is no saved lap.
  if (courseBest === undefined || (courseBest !== null && latest >= courseBest)) return
  if (times.slice(0, -1).some((previous) => previous <= latest)) return
  return latest
}

/** Tenths, as the banner shows a lap time. */
const shown = (seconds: number) => Math.round(seconds * 10)

/**
 * "Lap 2 · 3:33.0 · 246 W · +6.6 s", without what isn't known. `best` is the Best lap from before this Ride.
 * `name` says what it is, where another time on screen could be taken for it.
 */
export function lapBannerText(
  lap: number,
  seconds: number,
  averageWatts: number | null,
  best: number | null | undefined,
  name?: string,
): string {
  const tenths = shown(seconds)
  const parts = [`Lap ${lap}`, `${clock(Math.floor(tenths / 10))}.${tenths % 10}`]
  if (averageWatts !== null) parts.push(`${averageWatts} W`)
  if (best != null) {
    // Between the times as shown, so it always adds up.
    const apart = tenths - shown(best)
    const gap =
      apart === 0 ? 'level' : `${apart < 0 ? '−' : '+'}${(Math.abs(apart) / 10).toFixed(1)} s`
    parts.push(name ? `${gap} ${apart === 0 ? 'with' : 'on'} ${name}` : gap)
  }
  return parts.join(' · ')
}

export type RideNotice = { kind: 'lap' | 'best'; text: string }

const shownMs = { lap: 5_000, best: 4_000 }
/** News older than this is dropped rather than shown late. */
const waitMs = 10_000
/** Long enough to have read a notice that something then covered. */
const readMs = 2_000

/** The one place for passing news during a Ride: the lap banner and the best-power callout take turns. Times are real time. */
export function createNotices() {
  let queue: (RideNotice & { offeredAt: number; shownAt: number | null })[] = []
  let said: RideNotice | null = null

  return {
    offer(kind: RideNotice['kind'], text: string, nowMs: number) {
      // Newer news replaces its own kind, unless that is on screen.
      queue = queue.filter((n) => n.kind !== kind || n.shownAt !== null)
      queue.push({ kind, text, offeredAt: nowMs, shownAt: null })
    },
    drop(kind: RideNotice['kind']) {
      queue = queue.filter((n) => n.kind !== kind)
    },
    /** `blocked` while something more urgent is up. `said` is for screen readers: it changes once per notice. */
    view(nowMs: number, blocked: boolean): { shown: RideNotice | null; said: string } {
      queue = queue.filter((n) =>
        n.shownAt === null
          ? nowMs - n.offeredAt < waitMs
          : nowMs - n.shownAt < (blocked ? readMs : shownMs[n.kind]),
      )
      const first = queue[0]
      if (first) first.shownAt = blocked ? null : (first.shownAt ?? nowMs)
      if (first && !blocked) said = first
      return {
        shown: first && !blocked ? first : null,
        said: said && said === first ? said.text : '',
      }
    },
  }
}
