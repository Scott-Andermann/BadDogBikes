// What the Race screen says about the sim: labels and call-outs. No rules here.
import { partnersOf, type Deal } from './breakaway'
import { dogOf, type RaceState } from './raceSim'
import type { MoveKind } from './tactics'

const shout: Partial<Record<MoveKind, string>> = {
  attack: 'attacks!',
  surge: 'surges!',
  sprint: 'sprints!',
}

const said: Record<Deal['state'], string> = {
  working: 'is working with you',
  refusing: "won't pull",
  done: 'stops helping',
}

/** The newest move or change in a partnership worth shouting about, for a few seconds after it starts. */
export function callout(r: RaceState, seconds = 4): string | null {
  const dog = dogOf(r)
  const moves = r.racers
    .filter(
      (x) =>
        x.style &&
        x.finishedAt === null &&
        !x.traps.spill &&
        shout[x.move.kind] &&
        Math.abs(x.meters - dog.meters) < 150,
    )
    .map((x) => ({ at: x.move.from, text: `${x.name} ${shout[x.move.kind]}` }))
  const deals = partnersOf(r.racers, dog).flatMap((x) =>
    x.deal ? [{ at: x.deal.at, text: `${x.name} ${said[x.deal.state]}` }] : [],
  )
  const news = [...moves, ...deals]
    .filter((x) => r.t - x.at < seconds)
    .sort((a, b) => b.at - a.at)[0]
  return news?.text ?? null
}

/** Rows on the leaderboard during a Race. The summary lists everyone. */
const leaderboardRows = 5

/** The leader, then the rider with those nearest, two ahead where there are any. `order` is in race order. */
export function leaderboard<T extends { id: string }>(
  order: readonly T[],
  id: string,
): { place: number; racer: T }[] {
  const all = order.map((racer, i) => ({ place: i + 1, racer }))
  const at = order.findIndex((x) => x.id === id)
  const near = leaderboardRows - 1
  const from = Math.max(1, Math.min(at - 2, order.length - near))
  return [...all.slice(0, 1), ...all.slice(from, from + near)]
}

const counts = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** The rivals in a field of `fieldSize` riders, as words. */
export const rivalCount = (fieldSize: number): string => `${counts[fieldSize - 1]} rivals`

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
export const ordinal = (n: number): string =>
  `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`

export function lapClock(seconds: number): string {
  const centiseconds = Math.round(seconds * 100)
  return `${clock(centiseconds / 100)}.${String(centiseconds % 100).padStart(2, '0')}`
}
