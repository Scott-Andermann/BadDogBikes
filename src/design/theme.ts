export const color = {
  background: '#180F24',
  panel: '#291B38',
  raised: '#39294B',
  text: '#F5F0FA',
  secondary: '#B9ACC9',
  outline: '#907FA2',
  primary: '#FF786A',
  pressed: '#FF998F',
  onPrimary: '#180F24',
  focus: '#F5F0FA',
  connected: '#75E6BF',
  warning: '#FFD394',
  error: '#FFA6B4',
  /** A fill for what can't wait, with dark text on it. */
  alarm: '#FF5C73',
} as const

/** Line and bar colors, checked for color blindness against the panel color. */
export const chart = {
  rider: '#EE6557',
  compare: '#4E9BE8',
  reference: '#B9ACC9',
  grid: '#39294B',
} as const

export const grades = {
  Grey: '#A5A1B0',
  Cyan: '#54DDF0',
  Magenta: '#F477DC',
  Gold: '#F2CB68',
} as const
export type Grade = keyof typeof grades

export const regions = {
  Endurance: { name: 'Blue Hour', accent: '#72B8FF' },
  Threshold: { name: 'Furnace District', accent: '#FFA45E' },
  'VO2 Max': { name: 'Violet Heights', accent: '#AC8AFF' },
} as const
export type LevelType = keyof typeof regions

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { control: 12, panel: 16 } as const
export const touch = { minimum: 48, recovery: 64 } as const
/** For names and the main action only; everything else uses the system font. */
export const displayFont = 'TitanOne_400Regular'
export const type = {
  caption: { fontSize: 14, fontWeight: '500' },
  body: { fontSize: 17, fontWeight: '400' },
  action: { fontSize: 17, fontWeight: '700' },
  heading: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  power: { fontSize: 48, fontWeight: '800', letterSpacing: -1 },
} as const
