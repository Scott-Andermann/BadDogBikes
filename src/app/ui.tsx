import type { ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { art } from '../design/art'
import { color, grades, radius, space, touch, type Grade } from '../design/theme'
import { item, statNames, type Item, type Stat, type StatLine } from '../progression/catalog'
import type { Stats } from '../progression/rig'

export const statLabel: Record<Stat, string> = { burst: 'Burst', lungs: 'Lungs', grit: 'Grit', nose: 'Nose', hustle: 'Hustle' }
export const slotLabel = { dog: 'Dog', bike: 'Bike', head: 'Head', neck: 'Neck', trail: 'Trail' } as const

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.panel, style]}>{children}</View>
}

export function Button({ label, onPress, kind = 'primary', disabled, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary'; disabled?: boolean; style?: ViewStyle
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        kind === 'primary' ? { backgroundColor: pressed ? color.pressed : color.primary } : { borderColor: color.outline, borderWidth: 1.5, backgroundColor: pressed ? color.raised : 'transparent' },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[s.buttonText, { color: kind === 'primary' ? color.onPrimary : color.text }]}>{label}</Text>
    </Pressable>
  )
}

export const H = ({ children, size = 'heading' }: { children: ReactNode; size?: 'title' | 'heading' | 'sub' }) => (
  <Text style={size === 'title' ? s.title : size === 'heading' ? s.heading : s.sub}>{children}</Text>
)
export const P = ({ children, dim, style }: { children: ReactNode; dim?: boolean; style?: object }) => (
  <Text style={[s.body, dim && { color: color.secondary }, style]}>{children}</Text>
)

/** Decorative: the text beside it must carry the meaning. */
export const Icon = ({ source, size = 20 }: { source: number; size?: number }) => (
  <Image source={source} accessible={false} style={{ width: size, height: size, borderRadius: size / 5 }} />
)

/** An icon in line with the text after it. */
export const IconRow = ({ source, size, children }: { source: number; size?: number; children: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon source={source} size={size} />{children}</View>
)

export function Bar({ value, max, tint = color.primary, height = 10 }: { value: number; max: number; tint?: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, max === 0 ? 0 : value / max))
  return (
    <View style={[s.barTrack, { height }]}>
      <View style={{ width: `${pct * 100}%`, height, backgroundColor: tint, borderRadius: height / 2 }} />
    </View>
  )
}

export function StatBars({ stats, compare }: { stats: Stats; compare?: Stats }) {
  return (
    <View style={{ gap: space.sm }}>
      {statNames.map((stat) => {
        const diff = compare ? stats[stat] - compare[stat] : 0
        return (
          <View key={stat} style={s.statRow}>
            <Text style={s.statName}>{statLabel[stat]}</Text>
            <View style={{ flex: 1 }}><Bar value={stats[stat]} max={10} tint={statTint[stat]} /></View>
            <Text style={s.statValue}>{stats[stat]}</Text>
            {compare && <Text style={[s.statDiff, { color: diff > 0 ? color.connected : diff < 0 ? color.error : color.secondary }]}>{diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '·'}</Text>}
          </View>
        )
      })}
    </View>
  )
}

export const statTint: Record<Stat, string> = {
  burst: '#FF786A', lungs: '#54DDF0', grit: '#B9ACC9', nose: '#F2CB68', hustle: '#F477DC',
}

export const statLine = (stats: StatLine): string =>
  (Object.entries(stats) as [Stat, number][])
    .map(([k, v]) => `${statLabel[k]} ${v > 0 ? '+' : ''}${v}`)
    .join(' · ')

export function GradeBadge({ grade }: { grade: Grade }) {
  const symbol = { Grey: '○', Cyan: '◆', Magenta: '★', Gold: '♛' }[grade]
  return (
    <View style={[s.badge, { borderColor: grades[grade] }]}>
      <Text style={{ color: grades[grade], fontWeight: '800', fontSize: 13 }}>{symbol} {grade}</Text>
    </View>
  )
}

export function ItemSwatch({ entry, size = 44 }: { entry: Item; size?: number }) {
  if (entry.id === 'terrier') {
    return <Image source={art.portrait} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.raised }} />
  }
  const glyph = { dog: entry.name[0], bike: '⚙\uFE0E', head: '◠', neck: '◡', trail: '≈' }[entry.slot]
  return (
    <View style={{ width: size, height: size, borderRadius: entry.slot === 'dog' ? size / 2 : 10, borderWidth: 2, borderColor: entry.color, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: entry.color, fontSize: size * 0.45, fontWeight: '800' }}>{glyph}</Text>
    </View>
  )
}

export function ItemCard({ id, selected, onPress, note }: { id: string; selected?: boolean; onPress?: () => void; note?: string }) {
  const entry = item(id)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [s.itemCard, selected && { borderColor: color.primary, borderWidth: 2 }, pressed && { backgroundColor: color.raised }]}
    >
      <ItemSwatch entry={entry} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.itemName}>
          {entry.name}
          <Text style={s.itemTier}>  {slotLabel[entry.slot]}{entry.tier > 0 && entry.slot !== 'dog' ? ` · Tier ${entry.tier}` : ''}</Text>
        </Text>
        <Text style={s.itemStats}>{statLine(entry.stats)}</Text>
        {entry.perkText && <Text style={s.itemPerk}>Perk: {entry.perkText}</Text>}
        {note && <Text style={s.itemPerk}>{note}</Text>}
      </View>
      {selected && <Text style={{ color: color.primary, fontSize: 20, fontWeight: '800' }}>✓</Text>}
    </Pressable>
  )
}

export const s = StyleSheet.create({
  panel: { backgroundColor: color.panel, borderRadius: radius.panel, padding: space.lg, gap: space.md },
  button: { minHeight: touch.minimum, borderRadius: radius.control, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 17, fontWeight: '700' },
  title: { color: color.text, fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  heading: { color: color.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  sub: { color: color.text, fontSize: 18, fontWeight: '700' },
  body: { color: color.text, fontSize: 16 },
  barTrack: { backgroundColor: color.raised, borderRadius: 6, overflow: 'hidden', width: '100%' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statName: { color: color.secondary, width: 56, fontSize: 14, fontWeight: '600' },
  statValue: { color: color.text, width: 22, textAlign: 'right', fontWeight: '700' },
  statDiff: { width: 26, textAlign: 'right', fontWeight: '700', fontSize: 13 },
  badge: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  itemCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.control, borderWidth: 1, borderColor: color.raised, backgroundColor: color.panel },
  itemName: { color: color.text, fontSize: 16, fontWeight: '700' },
  itemTier: { color: color.secondary, fontSize: 13, fontWeight: '500' },
  itemStats: { color: color.secondary, fontSize: 14 },
  itemPerk: { color: color.warning, fontSize: 13 },
})
