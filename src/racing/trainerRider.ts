// The rider's own legs in a Race: watts come from the trainer, which follows the road's slope except on Autopilot.
import { complianceRules } from '../core/compliance'
import {
  maxSlope,
  type TrainerControl,
  type TrainerLink,
  type TrainerTelemetry,
} from '../core/trainer-link'
import { cardTuning } from './cards'

/** Smaller changes of slope can't be felt, and each one is a Bluetooth write. */
const slopeStep = 0.005

export type TrainerRider = ReturnType<typeof createTrainerRider>

export function createTrainerRider(link: TrainerLink, ftp: number, nowMs: () => number) {
  let latest: TrainerTelemetry | null = null
  let heardAtMs = nowMs()
  /** What Autopilot holds, from when it started until it ends. */
  let eased: number | null = null
  /** The watts ridden, not counting those against a Speed Trap's brake. */
  let cruising = 0
  let sent: TrainerControl = { kind: 'slope', slope: 0 }
  link.setControl(sent)
  const unsubscribe = link.subscribeTelemetry((sample) => {
    latest = sample
    heardAtMs = nowMs()
  })
  const silent = () => nowMs() - heardAtMs > complianceRules.silentMs
  const watts = () => (silent() ? 0 : (latest?.powerWatts ?? 0))

  return {
    silent,
    /** Measured power as a share of FTP; a trainer that has fallen silent counts as 0 W. */
    effort: () => watts() / ftp,
    cadence: () => (silent() ? 0 : (latest?.cadenceRpm ?? 0)),
    /**
     * Sends the road's slope as it changes. Autopilot holds half the watts ridden as it started, then gives the road
     * back. `wall` is a Speed Trap's brake: the steepest slope there is, whatever the road or Autopilot want.
     */
    steer(autopilot: boolean, road = 0, wall = false) {
      if (!wall) cruising = watts()
      eased = autopilot ? (eased ?? Math.round(cruising * cardTuning.autopilotLoad)) : null
      const next: TrainerControl =
        eased !== null && !wall
          ? { kind: 'erg', watts: eased }
          : { kind: 'slope', slope: wall ? maxSlope : road }
      if (next.kind === 'erg' && sent.kind === 'erg') return
      if (
        next.kind === 'slope' &&
        sent.kind === 'slope' &&
        Math.abs(next.slope - sent.slope) < slopeStep
      )
        return
      sent = next
      link.setControl(next)
    },
    stop: unsubscribe,
  }
}
