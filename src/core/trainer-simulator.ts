import { validControl } from './trainer-link'
import type {
  RiderCue,
  SimulatedLink,
  TrainerClock,
  TrainerConnectionState,
  TrainerControl,
  TrainerTelemetry,
} from './trainer-link'

const device = Object.freeze({ id: 'simulated-trainer', name: 'Simulated Trainer' })

export const simulatedTrainerProfiles = [
  'perfect',
  'fading',
  'cadence-collapse',
  'disconnect-reconnect',
] as const

export type SimulatedTrainerProfile = (typeof simulatedTrainerProfiles)[number]

const sampleIntervalMs = 1000
const failureStartsMs = 5000
const fadeDurationMs = 25_000
const outageStartsMs = 10_000
const outageEndsMs = 15_000

export function createSimulatedTrainer(
  clock: TrainerClock,
  profile: SimulatedTrainerProfile,
): SimulatedLink {
  const stateListeners = new Set<(state: TrainerConnectionState) => void>()
  const telemetryListeners = new Set<(sample: TrainerTelemetry) => void>()
  let state: TrainerConnectionState = 'disconnected'
  let stateVersion = 0
  let control: TrainerControl = { kind: 'erg', watts: 0 }
  let cue: RiderCue = { targetWatts: 0, planWatts: 0 }
  let stop: (() => void) | undefined

  function changeState(next: TrainerConnectionState) {
    if (state === next) return
    state = next
    const version = ++stateVersion
    for (const listener of stateListeners) {
      if (stateVersion !== version) break
      listener(next)
    }
  }

  return {
    scan: async () => [device],
    async connect(deviceId) {
      if (deviceId !== device.id) throw new Error('Unknown trainer')
      if (stop) return
      const startedAtMs = clock.nowMs()
      const cancel = clock.every(sampleIntervalMs, () => {
        if (stop !== cancel) return
        const timestampMs = clock.nowMs()
        const elapsedMs = timestampMs - startedAtMs
        const inOutage =
          profile === 'disconnect-reconnect' &&
          elapsedMs >= outageStartsMs &&
          elapsedMs < outageEndsMs
        changeState(inOutage ? 'disconnected' : 'connected')
        if (inOutage || stop !== cancel) return

        const targetWatts = control.kind === 'erg' ? control.watts : cue.targetWatts
        const fadeProgress = Math.min(
          1,
          Math.max(0, (elapsedMs - failureStartsMs) / fadeDurationMs),
        )
        const sample: TrainerTelemetry = {
          timestampMs,
          powerWatts:
            profile === 'fading' ? Math.round(targetWatts * (1 - 0.4 * fadeProgress)) : targetWatts,
          cadenceRpm: profile === 'cadence-collapse' && elapsedMs >= failureStartsMs ? 45 : 90,
        }
        for (const listener of telemetryListeners) {
          if (stop !== cancel) break
          listener(sample)
        }
      })
      stop = cancel
      changeState('connected')
    },
    async disconnect() {
      stop?.()
      stop = undefined
      changeState('disconnected')
    },
    getConnectionState: () => state,
    subscribeConnectionState(listener) {
      stateListeners.add(listener)
      return () => stateListeners.delete(listener)
    },
    subscribeTelemetry(listener) {
      telemetryListeners.add(listener)
      return () => telemetryListeners.delete(listener)
    },
    setControl(next) {
      control = validControl(next)
    },
    cue(next) {
      cue = next
    },
  }
}
