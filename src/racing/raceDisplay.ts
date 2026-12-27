// What the Race screen says about the sim: labels and call-outs. No rules here.
import { partnersOf, type Deal } from './breakaway'
import { dogOf, type Racer, type RaceState } from './raceSim'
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

/** What the riders chasing with the rider are doing. Nothing for a rider who is clear or alone. */
function chased(r: RaceState, dog: Racer): { at: number; text: string }[] {
  const { chase, chaseNews: news } = dog
  const partners = partnersOf(r.racers, dog)
  if (!news || !chase || chase.gone !== null || partners.length === 0) return []
  const names = partners.flatMap((x) => (x.move.inChase ? [x.name] : []))
  const text =
    news.state === 'refusing'
      ? 'Nobody will pull'
      : news.state === 'done'
        ? 'The chase has given up'
        : names.length > 2
          ? `${names.length} rivals are chasing`
          : names.length === 2
            ? `${names[0]} and ${names[1]} are chasing`
            : names.length === 1
              ? `${names[0]} is chasing`
              : null
  return text === null ? [] : [{ at: news.at, text }]
}

/** Who is going with the rider's Attack, once every NPC asked has decided. */
function answered(r: RaceState, dog: Racer): { at: number; text: string }[] {
  const { answers = [], unanswered = false } = dog.attack ?? {}
  if (answers.length === 0 || answers.some((a) => a.going === null)) return []
  const names = answers.flatMap((a) => (a.going ? [r.racers.find((x) => x.id === a.id)!.name] : []))
  const text =
    names.length === 1
      ? `${names[0]} goes with you`
      : names.length === 2
        ? `${names[0]} and ${names[1]} go with you`
        : names.length > 2
          ? `${names.length} rivals go with you`
          : !unanswered
            ? 'Nobody goes with you'
            : null
  return text === null ? [] : [{ at: Math.max(...answers.map((a) => a.at)), text }]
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
  const news = [...moves, ...deals, ...chased(r, dog), ...answered(r, dog)]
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
