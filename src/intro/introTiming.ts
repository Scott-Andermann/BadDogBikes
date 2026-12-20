export const introTiming = {
  /** From here to the end the film shows the empty garage, cut to repeat without a jump. */
  loopFromSeconds: 5,
  fadeMs: 350,
  /** Leaves even if the film never plays or never ends. Longer than the 3D scene's own timeout. */
  giveUpMs: 14_000,
} as const

/** Whether the film should make way for the app. */
export function introIsOver(s: {
  /** The film has played through once. */
  ended: boolean
  /** The rider tapped, or the film can't or shouldn't play. */
  dismissed: boolean
  /** The 3D scene is still starting and the next screen needs it. */
  sceneLoading: boolean
}): boolean {
  return s.dismissed || (s.ended && !s.sceneLoading)
}
