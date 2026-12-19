// The rider's own legs in a Race: watts come from the trainer, which lies flat except on Autopilot.
import { complianceRules } from '../core/compliance'
import type { TrainerLink, TrainerTelemetry } from '../core/trainer-link'
import { cardTuning } from './cards'

export type TrainerRider = ReturnType<typeof createTrainerRider>

export function createTrainerRider(link: TrainerLink, ftp: number, nowMs: () => number) {
  let latest: TrainerTelemetry | null = null
  let heardAtMs = nowMs()
  let resting = false
  link.setControl({ kind: 'slope', slope: 0 })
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
    /** Autopilot holds half the watts ridden as it started, then gives the flat road back. */
    steer(autopilot: boolean) {
      if (autopilot === resting) return
      resting = autopilot
      link.setControl(
        autopilot
          ? { kind: 'erg', watts: Math.round(watts() * cardTuning.autopilotLoad) }
          : { kind: 'slope', slope: 0 },
      )
    },
    stop: unsubscribe,
  }
}
