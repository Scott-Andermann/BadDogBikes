// What the Race screen says about the sim: labels, call-outs and looks. No rules here.
import type { RivalRig } from '../race/protocol'
import { effortFor } from './physics'
import { dogOf, type Racer, type RaceState } from './raceSim'
import type { MoveKind, Style } from './tactics'

export const npcLook: Record<Style, RivalRig> = {
  attacker: { dog: 'terrier', bike: 'paper-fixie', head: null, tint: '#FF786A' },
  engine: { dog: 'greyhound', bike: 'alley-cruiser', head: null, tint: '#F2CB68' },
  sitter: { dog: 'greyhound', bike: 'coral-bmx', head: null, tint: '#AC8AFF' },
}

const doing: Record<MoveKind, string> = {
  sit: 'sitting in',
  pull: 'setting the pace',
  swap: 'dropping back',
  attack: 'attacking',
  surge: 'surging',
  intervals: 'going hard, then easy',
  chase: 'chasing',
  recover: 'recovering',
  sprint: 'sprinting',
}
export const doingNow = (x: Racer): string => (x.tired ? 'out of legs' : doing[x.move.kind])

const shout: Partial<Record<MoveKind, string>> = {
  attack: 'attacks!',
  surge: 'surges!',
  intervals: 'starts hard intervals!',
  sprint: 'sprints!',
}

/** The newest move worth shouting about, for a few seconds after it starts. */
export function callout(r: RaceState, seconds = 4): string | null {
  const dog = dogOf(r)
  const news = r.racers
    .filter(
      (x) =>
        x.style &&
        x.finishedAt === null &&
        shout[x.move.kind] &&
        r.t - x.move.from < seconds &&
        Math.abs(x.meters - dog.meters) < 150,
    )
    .sort((a, b) => b.move.from - a.move.from)[0]
  return news ? `${news.name} ${shout[news.move.kind]}` : null
}

/** Share of watts the draft saves the rider at this speed. */
export const wattsSaved = (x: Racer): number =>
  x.speed < 1 ? 0 : 1 - effortFor(x.speed, 1 - x.draft) / effortFor(x.speed)

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
export const ordinal = (n: number): string =>
  `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
