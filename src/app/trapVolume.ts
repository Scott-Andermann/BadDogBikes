export const volumeSteps = 20

/** The volume at a share of the slider's length, in steps of 5%. Never silent: that is what the mute is for. */
export const volumeAt = (share: number): number =>
  Math.min(volumeSteps, Math.max(1, Math.round(share * volumeSteps))) / volumeSteps
