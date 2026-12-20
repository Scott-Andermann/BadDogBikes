// What the Race screen says about the sim: labels and call-outs. No rules here.
import { dogOf, type RaceState } from './raceSim'
import type { SpillKind } from '../route/spill'
import type { MoveKind } from './tactics'

const shout: Partial<Record<MoveKind, string>> = {
  attack: 'attacks!',
  surge: 'surges!',
  intervals: 'starts hard intervals!',
  sprint: 'sprints!',
}

const mishap: Record<SpillKind, string> = {
  fishtail: 'fishtails!',
  spinout: 'spins out!',
  wipeout: 'wipes out!',
  flat: 'has a flat tire!',
  chain: 'drops a chain!',
}

/** The newest Spill or move worth shouting about, for a few seconds after it starts. */
export function callout(r: RaceState, seconds = 4): string | null {
  const dog = dogOf(r)
  const fallen = r.racers
    .filter((x) => x.style && x.traps.spill && Math.abs(x.meters - dog.meters) < 150)
    .sort((a, b) => a.traps.spill!.age - b.traps.spill!.age)[0]
  if (fallen && fallen.traps.spill!.age < seconds)
    return `${fallen.name} ${mishap[fallen.traps.spill!.kind]}`
  const news = r.racers
    .filter(
      (x) =>
        x.style &&
        x.finishedAt === null &&
        !x.traps.spill &&
        shout[x.move.kind] &&
        r.t - x.move.from < seconds &&
        Math.abs(x.meters - dog.meters) < 150,
    )
    .sort((a, b) => b.move.from - a.move.from)[0]
  return news ? `${news.name} ${shout[news.move.kind]}` : null
}

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
export const ordinal = (n: number): string =>
  `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
