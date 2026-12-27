export type TrainerDevice = Readonly<{ id: string; name: string }>
export type TrainerConnectionState = 'disconnected' | 'connecting' | 'connected'
export type TrainerTelemetry = Readonly<{
  timestampMs: number
  powerWatts: number
  cadenceRpm: number
  heartRateBpm?: number
}>

/** Readings outside these count as never sent: the FIT encoder throws above 254, which loses the whole file. */
export const sensorLimits = { heartRate: { min: 30, max: 250 }, cadence: { max: 254 } } as const

/** What the app asks the trainer to do: hold a power, or feel like a hill so the rider sets the power. */
export type TrainerControl =
  | Readonly<{ kind: 'erg'; watts: number }>
  /** Rise over run, limited to ±`maxSlope`. */
  | Readonly<{ kind: 'slope'; slope: number }>

export const maxSlope = 0.15

/** Rejects values a trainer can't use and limits the slope. Every TrainerLink applies it to new controls. */
export function validControl(control: TrainerControl): TrainerControl {
  if (control.kind === 'erg') {
    if (!Number.isFinite(control.watts) || control.watts < 0) {
      throw new RangeError('Invalid target watts')
    }
    return control
  }
  if (!Number.isFinite(control.slope)) throw new RangeError('Invalid slope')
  return { kind: 'slope', slope: Math.max(-maxSlope, Math.min(maxSlope, control.slope)) }
}

export interface TrainerLink {
  scan(): Promise<readonly TrainerDevice[]>
  connect(deviceId: string): Promise<void>
  disconnect(): Promise<void>
  getConnectionState(): TrainerConnectionState
  subscribeConnectionState(listener: (state: TrainerConnectionState) => void): () => void
  subscribeDistance?(listener: (totalMeters: number) => void): () => void
  subscribeTelemetry(listener: (sample: TrainerTelemetry) => void): () => void
  /** Set the desired control, including during a temporary connection loss. */
  setControl(control: TrainerControl): void
}

/** What the rider sees. A real rider reads the screen; simulated riders are told. */
export type RiderCue = Readonly<{ targetWatts: number; planWatts: number }>

export interface SimulatedLink extends TrainerLink {
  cue(cue: RiderCue): void
}

export interface TrainerClock {
  nowMs(): number
  /** Schedule a repeating callback and return its cancellation function. */
  every(intervalMs: number, callback: () => void): () => void
}
