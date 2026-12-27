// A Trainer Link driven by the on-screen PEDAL and PUSH pads, until a Bluetooth trainer replaces it (#8).
import {
  validControl,
  type RiderCue,
  type SimulatedLink,
  type TrainerClock,
  type TrainerConnectionState,
  type TrainerControl,
  type TrainerTelemetry,
} from '../core/trainer-link'
import { createPadRider, stepPadRider } from './padRider'

const device = { id: 'pads', name: 'On-screen pads' } as const
const sampleMs = 250
const ergCadence = 85

export type Pads = { pedaling: boolean; push: boolean }
export type PadTrainer = SimulatedLink & {
  setPads(pads: Pads): void
  /** The simulated rider's freshness, 0–1. */
  legs(): number
}

export function createPadTrainer(clock: TrainerClock, ftp: number): PadTrainer {
  const stateListeners = new Set<(state: TrainerConnectionState) => void>()
  const telemetryListeners = new Set<(sample: TrainerTelemetry) => void>()
  let state: TrainerConnectionState = 'disconnected'
  let control: TrainerControl = { kind: 'erg', watts: 0 }
  let cue: RiderCue = { targetWatts: 0, planWatts: 0 }
  let pads: Pads = { pedaling: false, push: false }
  let rider = createPadRider(0)
  let stop: (() => void) | undefined

  const changeState = (next: TrainerConnectionState) => {
    if (state === next) return
    state = next
    for (const listener of [...stateListeners]) listener(next)
  }

  const sample = () => {
    const erg = control.kind === 'erg'
    const ridden = stepPadRider(
      rider,
      sampleMs / 1000,
      erg ? { pedaling: true, push: false, ...cue, ftp } : { ...pads, ...cue, ftp },
    )
    // In ERG the trainer holds the watts for the rider, so no pad needs holding.
    rider =
      control.kind === 'erg' ? { ...ridden, watts: control.watts, cadence: ergCadence } : ridden
    const reading = {
      timestampMs: clock.nowMs(),
      powerWatts: Math.round(rider.watts),
      cadenceRpm: Math.round(rider.cadence),
    }
    for (const listener of [...telemetryListeners]) listener(reading)
  }

  return {
    scan: async () => [device],
    async connect(deviceId) {
      if (deviceId !== device.id) throw new Error('Unknown trainer')
      stop ??= clock.every(sampleMs, sample)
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
    setPads(next) {
      pads = next
    },
    legs: () => rider.legs,
  }
}
