import type { LevelType } from './plan'

export const REGIONS = {
  endurance: {
    name: 'Blue Hour',
    boss: { id: 'breakwater', name: 'Breakwater', signature: 'steady-pressure' },
  },
  threshold: {
    name: 'Furnace District',
    boss: { id: 'foundry', name: 'Foundry', signature: 'repeated-accelerations' },
  },
  vo2Max: {
    name: 'Violet Heights',
    boss: { id: 'skyline', name: 'Skyline', signature: 'late-attack' },
  },
} as const satisfies Record<
  LevelType,
  { name: string; boss: { id: string; name: string; signature: string } }
>

export const RIVALS = [
  { id: 'zip', name: 'Zip', quirk: 'fast-start' },
  { id: 'moxie', name: 'Moxie', quirk: 'fast-finish' },
  { id: 'patch', name: 'Patch', quirk: 'steady-pace' },
  { id: 'bolt', name: 'Bolt', quirk: 'alternating-pace' },
  { id: 'scout', name: 'Scout', quirk: 'mid-race-acceleration' },
  { id: 'echo', name: 'Echo', quirk: 'late-fade' },
] as const

export const RUN_MAP_TUNING = {
  recoveryBranchCount: 3,
  rewardTypes: ['bones', 'upgrade', 'dogUnlockProgress'],
  events: ['canal-detour', 'street-meet'],
  shopChance: 0.15,
  eventChance: 0.25,
  bossDifficulty: { base: 1, perDepth: 0.05, cap: 1.5 },
} as const
