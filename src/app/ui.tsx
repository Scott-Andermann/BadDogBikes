import { useEffect, useRef, type ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { itemArt } from '../design/itemArt'
import { color, displayFont, grades, radius, space, touch, type Grade } from '../design/theme'
import { statNames, type Item, type Stat, type StatLine } from '../progression/catalog'
import type { Stats } from '../progression/rig'

export const statLabel: Record<Stat, string> = {
  cornering: 'Cornering',
  braking: 'Braking',
  cards: 'Cards',
  aero: 'Aero',
  drafting: 'Drafting',
  wake: 'Aero wake',
}
export const slotLabel = {
  dog: 'Dog',
  move: 'Move',
  bike: 'Bike',
  head: 'Head',
  neck: 'Neck',
  trail: 'Trail',
} as const

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.panel, style]}>{children}</View>
}

export function Button({
  label,
  accessibilityLabel,
  onPress,
  kind = 'primary',
  disabled,
  style,
}: {
  label: string
  accessibilityLabel?: string
  onPress: () => void
  kind?: 'primary' | 'secondary'
  disabled?: boolean
  style?: ViewStyle
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        kind === 'primary'
          ? { backgroundColor: pressed ? color.pressed : color.primary }
          : {
              borderColor: color.outline,
              borderWidth: 1.5,
              backgroundColor: pressed ? color.raised : 'transparent',
            },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[s.buttonText, { color: kind === 'primary' ? color.onPrimary : color.text }]}>
        {label}
      </Text>
    </Pressable>
  )
}

export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View
      style={{
        width: '100%',
        maxWidth: 760,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.lg,
        paddingBottom: space.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        style={({ pressed }) => ({
          width: touch.minimum,
          height: touch.minimum,
          borderRadius: radius.control,
          backgroundColor: pressed ? color.raised : color.panel,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Text style={{ color: color.text, fontSize: 28, lineHeight: 32 }}>‹</Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ flex: 1, color: color.text, fontFamily: displayFont, fontSize: 26 }}
      >
        {title}
      </Text>
    </View>
  )
}

/** A square − or + button. Holding it down repeats it. */
export function Step({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string
  glyph: string
  disabled: boolean
  onPress: () => void
}) {
  const latest = useRef(onPress)
  latest.current = onPress
  const repeat = useRef<ReturnType<typeof setInterval>>(undefined)
  const stop = () => clearInterval(repeat.current)
  useEffect(() => {
    if (disabled) stop()
  }, [disabled])
  useEffect(() => stop, [])
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      delayLongPress={400}
      onLongPress={() => {
        stop()
        repeat.current = setInterval(() => latest.current(), 90)
      }}
      onPressOut={stop}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.control,
        borderWidth: 1.5,
        borderColor: color.outline,
        backgroundColor: pressed ? color.raised : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Text style={{ color: color.text, fontSize: 24, fontWeight: '700' }}>{glyph}</Text>
    </Pressable>
  )
}

export const Toggle = ({
  label,
  note,
  on,
  onPress,
}: {
  label: string
  note: string
  on: boolean
  onPress: () => void
}) => (
  <Pressable
    accessibilityRole="switch"
    accessibilityState={{ checked: on }}
    accessibilityLabel={label}
    onPress={onPress}
    style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.minimum }}
  >
    <View style={{ flex: 1 }}>
      <P style={{ fontWeight: '700' }}>{label}</P>
      <P dim style={{ fontSize: 14 }}>
        {note}
      </P>
    </View>
    <View
      style={{
        width: 54,
        height: 32,
        borderRadius: 16,
        padding: 3,
        backgroundColor: on ? color.connected : color.raised,
        alignItems: on ? 'flex-end' : 'flex-start',
      }}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          backgroundColor: on ? color.onPrimary : color.text,
        }}
      />
    </View>
  </Pressable>
)

export const H = ({
  children,
  size = 'heading',
}: {
  children: ReactNode
  size?: 'title' | 'heading' | 'sub'
}) => (
  <Text style={size === 'title' ? s.title : size === 'heading' ? s.heading : s.sub}>
    {children}
  </Text>
)
export const P = ({
  children,
  dim,
  style,
}: {
  children: ReactNode
  dim?: boolean
  style?: object
}) => <Text style={[s.body, dim && { color: color.secondary }, style]}>{children}</Text>

/** Decorative: the text beside it must carry the meaning. */
export const Icon = ({ source, size = 20 }: { source: number; size?: number }) => (
  <Image
    source={source}
    accessible={false}
    style={{ width: size, height: size, borderRadius: size / 5 }}
  />
)

/** An icon in line with the text after it. */
export const IconRow = ({
  source,
  size,
  children,
}: {
  source: number
  size?: number
  children: ReactNode
}) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <Icon source={source} size={size} />
    {children}
  </View>
)

export function Bar({
  value,
  max,
  tint = color.primary,
  height = 10,
}: {
  value: number
  max: number
  tint?: string
  height?: number
}) {
  const pct = Math.max(0, Math.min(1, max === 0 ? 0 : value / max))
  return (
    <View style={[s.barTrack, { height }]}>
      <View
        style={{ width: `${pct * 100}%`, height, backgroundColor: tint, borderRadius: height / 2 }}
      />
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
            <View style={{ flex: 1 }}>
              <Bar value={stats[stat]} max={10} tint={statTint[stat]} />
            </View>
            <Text style={s.statValue}>{stats[stat]}</Text>
            {compare && (
              <Text
                style={[
                  s.statDiff,
                  { color: diff > 0 ? color.connected : diff < 0 ? color.error : color.secondary },
                ]}
              >
                {diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '·'}
              </Text>
            )}
          </View>
        )
      })}
    </View>
  )
}

export const statTint: Record<Stat, string> = {
  cornering: '#FF786A',
  braking: '#FFA45E',
  cards: '#F2CB68',
  aero: '#54DDF0',
  drafting: '#75E6BF',
  wake: '#AC8AFF',
}

export const gradeSymbol: Record<Grade, string> = { Grey: '○', Cyan: '◆', Magenta: '★', Gold: '♛' }

export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <View style={[s.badge, { borderColor: grades[grade] }]}>
      <Text style={{ color: grades[grade], fontWeight: '800', fontSize: 13 }}>
        {gradeSymbol[grade]} {grade}
      </Text>
    </View>
  )
}

export function ItemPicture({
  entry,
  size = 56,
  silhouette,
}: {
  entry: Item
  size?: number
  silhouette?: boolean
}) {
  if (entry.slot === 'move')
    return (
      <Text
        style={{
          color: silhouette ? color.outline : entry.color,
          fontSize: size * 0.7,
          lineHeight: size,
        }}
      >
        ★
      </Text>
    )
  return (
    <Image
      source={itemArt[entry.id]}
      accessibilityIgnoresInvertColors
      style={{ width: size, height: size, tintColor: silhouette ? color.outline : undefined }}
      resizeMode="contain"
    />
  )
}

/** Stat changes as colored chips, e.g. "Braking +2". */
export function StatChips({ stats }: { stats: StatLine }) {
  if (Object.keys(stats).length === 0)
    return <P dim>Starter item: no stats. Earn better ones by riding.</P>
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {(Object.entries(stats) as [Stat, number][]).map(([stat, value]) => (
        <View
          key={stat}
          style={[s.chip, { borderColor: value > 0 ? statTint[stat] : color.outline }]}
        >
          <Text
            style={{
              color: value > 0 ? statTint[stat] : color.secondary,
              fontWeight: '800',
              fontSize: 14,
            }}
          >
            {statLabel[stat]} {value > 0 ? `+${value}` : value}
          </Text>
        </View>
      ))}
    </View>
  )
}

export const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.md },
  panel: {
    backgroundColor: color.panel,
    borderRadius: radius.panel,
    padding: space.lg,
    gap: space.md,
  },
  button: {
    minHeight: touch.minimum,
    borderRadius: radius.control,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 17, fontWeight: '700' },
  title: { color: color.text, fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  heading: { color: color.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  sub: { color: color.text, fontSize: 18, fontWeight: '700' },
  body: { color: color.text, fontSize: 16 },
  barTrack: { backgroundColor: color.raised, borderRadius: 6, overflow: 'hidden', width: '100%' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statName: { color: color.secondary, width: 76, fontSize: 14, fontWeight: '600' },
  statValue: { color: color.text, width: 22, textAlign: 'right', fontWeight: '700' },
  statDiff: { width: 26, textAlign: 'right', fontWeight: '700', fontSize: 13 },
  badge: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  display: { color: color.text, fontFamily: displayFont, fontSize: 34, lineHeight: 40 },
})
