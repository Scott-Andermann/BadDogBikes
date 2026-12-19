export type TrainerDevice = Readonly<{ id: string; name: string }>
export type TrainerConnectionState = 'disconnected' | 'connecting' | 'connected'
export type TrainerTelemetry = Readonly<{
  timestampMs: number
  powerWatts: number
  cadenceRpm: number
  heartRateBpm?: number
}>

export interface TrainerLink {
  scan(): Promise<readonly TrainerDevice[]>
  connect(deviceId: string): Promise<void>
  disconnect(): Promise<void>
  getConnectionState(): TrainerConnectionState
  subscribeConnectionState(listener: (state: TrainerConnectionState) => void): () => void
  subscribeTelemetry(listener: (sample: TrainerTelemetry) => void): () => void
  /** Set the desired ERG target, including during a temporary connection loss. */
  setTargetWatts(watts: number): void
}

export interface TrainerClock {
  nowMs(): number
  /** Schedule a repeating callback and return its cancellation function. */
  every(intervalMs: number, callback: () => void): () => void
}
