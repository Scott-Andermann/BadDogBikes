// The rider's own legs in a Race: watts come from the trainer, which follows the road's slope except on Autopilot.
import { complianceRules } from '../core/compliance'
import type { TrainerControl, TrainerLink, TrainerTelemetry } from '../core/trainer-link'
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
  const reading = () => (silent() ? null : (latest?.powerWatts ?? null))
  const watts = () => reading() ?? 0

  return {
    silent,
    /** The latest measured watts, or null before the first and once the trainer has fallen silent. */
    reading,
    watts,
    /** Measured power as a share of FTP; a trainer that has fallen silent counts as 0 W. */
    effort: () => watts() / ftp,
    cadence: () => (silent() ? 0 : (latest?.cadenceRpm ?? 0)),
    /**
     * Sends the road's slope as it changes. Autopilot holds half the watts ridden as it started, then gives the road
     * back. `brake` is the slope that slows the rider for a Speed Trap, or 0: it goes over Autopilot, but never
     * eases a climb that is steeper still. A rider who is `down` after a Spill gets a flat road, as the trainer can't
     * ask for watts from someone who has to stop pedaling.
     */
    steer(autopilot: boolean, road = 0, brake = 0, down = false) {
      if (!brake && !down) cruising = watts()
      eased = autopilot ? (eased ?? Math.round(cruising * cardTuning.autopilotLoad)) : null
      const next: TrainerControl =
        eased !== null && !brake && !down
          ? { kind: 'erg', watts: eased }
          : { kind: 'slope', slope: down ? 0 : brake ? Math.max(brake, road) : road }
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
    /** A trainer that was disconnected on purpose has forgotten its target, and `steer` only sends changes. */
    resend: () => link.setControl(sent),
    stop: unsubscribe,
  }
}
