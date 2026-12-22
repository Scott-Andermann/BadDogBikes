export type Rect = { x: number; y: number; width: number; height: number }

export type UnityLayerProps = {
  /** Where the race view sits on screen; null hides the layer (it stays loaded). */
  rect: Rect | null
  /** Which load of the scene this is. The web loads a new frame for each, and every message says which it came from. */
  attempt: number
  onMessage: (raw: string, attempt: number) => void
  /** Web only: the download share (null while the total is unknown) and bytes received that the frame reports, to be checked by the receiver. */
  onProgress: (value: number | null, bytes: number | undefined, attempt: number) => void
  /** Hands the host a function that posts a JSON string to Unity's RaceBridge. */
  registerSend: (send: ((json: string) => void) | null) => void
  /** `blocked`: the build is there but its files could not be fetched. Otherwise there is no build here. */
  onUnavailable: (blocked: boolean, attempt: number) => void
}
