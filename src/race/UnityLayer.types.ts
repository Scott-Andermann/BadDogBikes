export type Rect = { x: number; y: number; width: number; height: number }

export type UnityLayerProps = {
  /** Where the race view sits on screen; null hides the layer (it stays loaded). */
  rect: Rect | null
  onMessage: (raw: string) => void
  /** Hands the host a function that posts a JSON string to Unity's RaceBridge. */
  registerSend: (send: ((json: string) => void) | null) => void
  onUnavailable: () => void
}
