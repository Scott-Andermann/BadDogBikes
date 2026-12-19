/** Each Dog's signature move. The animation lives in Unity (SignatureMoves.cs), keyed by the same Dog id. */
export const signatures: Record<string, { name: string; line: string }> = {
  terrier: { name: 'Alley Backflip', line: 'Full flip, hard landing, waves at the crowd.' },
  greyhound: { name: 'Ghost Sprint', line: 'Tucks in and surges clean off the rollers.' },
  corgi: { name: 'Biscuit Hop', line: 'Three big bunny hops, all wiggle.' },
  husky: { name: 'Moon Howl', line: 'Holds a wheelie and howls at the moon.' },
  dalmatian: { name: 'Spot Spin', line: 'Two spins on the front wheel, tongue out.' },
  whippet: { name: 'Lightning Dash', line: 'Gone off one side, back from the other.' },
}
