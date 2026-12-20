// What a racer's gear changes in a Race.
import { maxSlope } from '../core/trainer-link'
import { cardTuning } from './cards'
import { drafting } from './physics'

export type RaceTraits = {
  /** Corner speed allowed, as a share of the posted one. */
  corner: number
  /** The slope a trainer simulates to brake for a corner. */
  brakeSlope: number
  /** Seconds above FTP that earn a card. */
  cardSeconds: number
  /** Share of air drag this rider has, in or out of a draft. */
  drag: number
  /** Share of air drag saved behind one rider, and behind two or more in line. */
  saving: number
  lineSaving: number
  /** Share of the draft left for riders behind. */
  wake: number
}

/** No gear at all, as on a Route Ride. */
export const standardRider: RaceTraits = {
  corner: 1,
  brakeSlope: maxSlope,
  cardSeconds: cardTuning.earnSeconds,
  drag: 1,
  saving: drafting.saving,
  lineSaving: drafting.lineSaving,
  wake: 1,
}
