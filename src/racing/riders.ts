// Scripted riders for checking a Race's balance: they ride through the same inputs as a person.
import { playCard, createRace, dogOf, raceOver, stepRace, type RaceState } from './raceSim'
import { freshRider, rideDemo, type DemoRider } from './demoRider'

export type Script = (
  race: RaceState,
  legs: DemoRider,
) => { pedal: boolean; push: boolean; play?: boolean; effort?: number }

/** The same watts all race long, ignoring everyone. */
export const steady =
  (effort: number): Script =>
  () => ({ pedal: true, push: false, effort })

const nextAhead = (race: RaceState) => {
  const dog = dogOf(race)
  return race.racers
    .filter((x) => x !== dog && x.meters > dog.meters)
    .sort((a, b) => a.meters - b.meters)[0]
}

/** Sits on wheels, follows moves while the legs allow it, and saves the rest for the finish. */
export const tactical: Script = (race, legs) => {
  const dog = dogOf(race)
  const ahead = nextAhead(race)
  const gap = ahead ? ahead.meters - dog.meters : 0
  if (race.raceMeters - dog.meters < 280) return { pedal: true, push: true }
  const push = ahead !== undefined && gap > 5 && gap < 60 && legs.legs > 0.35
  return { pedal: !push, push }
}

export type RaceLog = { race: RaceState; meanEffort: number; seconds: number }

/** Rides a whole Race. `watch` sees every step. */
export function rideRace(
  meters: number,
  seed: number,
  script: Script,
  watch?: (r: RaceState) => void,
  /** The length the NPCs' strength is set for: 45 minutes adds nothing for a short Race. */
  minutes = 45,
): RaceLog {
  const dt = 0.1
  let race = createRace(meters, seed, {}, undefined, undefined, undefined, { minutes }),
    legs = freshRider(),
    work = 0
  while (!raceOver(race) && race.t < 7200) {
    const held = script(race, legs)
    if (held.play && race.hand[0]) race = playCard(race, race.hand[0])
    legs =
      held.effort === undefined ? rideDemo(legs, held, 1, dt) : { ...legs, effort: held.effort }
    race = stepRace(race, dt, legs.effort)
    work += legs.effort * dt
    watch?.(race)
  }
  return { race, meanEffort: work / race.t, seconds: race.t }
}
