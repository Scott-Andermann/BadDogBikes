// Pieces drawn over the race scene, shared by Rides and the Ramp Test.
import { useEffect, type ReactNode } from 'react'
import { AccessibilityInfo, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import type { RideNotice } from './lapTimeBanner'
import { Icon } from './ui'

export const glass = '#180F24D9' // panels over the scene

export type Cell = { label: string; value: string; tint: string; icon?: number }

/** Names the key for a control, after its label. A phone has no keyboard, so it shows nothing there. */
export const webKey = (key: string) => (Platform.OS === 'web' ? ` · ${key}` : '')

/** The one data row on top of the race, with optional quit and pause buttons and an optional progress bar under it. */
export function DataRow({
  cells,
  onQuit,
  onPause,
  quitLabel = 'Quit Ride (Forfeit)',
  pauseLabel = 'Pause Ride',
  pauseKey,
  children,
}: {
  cells: Cell[]
  onQuit?: () => void
  onPause?: () => void
  quitLabel?: string
  pauseLabel?: string
  pauseKey?: string
  children?: ReactNode
}) {
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: glass }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space.sm,
          paddingVertical: space.xs,
        }}
      >
        {cells.map((cell, i) => (
          <View key={i} style={{ flexGrow: 1, flexShrink: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' }}>
              {cell.icon !== undefined && <Icon source={cell.icon} size={24} />}
              <Text
                numberOfLines={1}
                style={{ flexShrink: 1, color: color.secondary, fontSize: 12, fontWeight: '600' }}
              >
                {cell.label}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={{ color: cell.tint, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 }}
            >
              {cell.value}
            </Text>
          </View>
        ))}
        {onPause && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pauseLabel}
            onPress={onPause}
            style={{
              width: 40,
              height: 48,
              gap: 2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ flexDirection: 'row', gap: 5 }}>
              <View
                style={{ width: 5, height: 18, borderRadius: 1, backgroundColor: color.text }}
              />
              <View
                style={{ width: 5, height: 18, borderRadius: 1, backgroundColor: color.text }}
              />
            </View>
            {Platform.OS === 'web' && pauseKey && (
              <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '600' }}>
                {pauseKey}
              </Text>
            )}
          </Pressable>
        )}
        {onQuit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={quitLabel}
            onPress={onQuit}
            style={{ width: 40, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: color.secondary, fontSize: 18, fontWeight: '800' }}>✕</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  )
}

export const chipText = { color: color.text, fontWeight: '800', fontSize: 13 } as const

export const Chip = ({ children }: { children: ReactNode }) => (
  <Text
    style={{
      ...chipText,
      backgroundColor: glass,
      borderRadius: 8,
      overflow: 'hidden',
      paddingHorizontal: 8,
      paddingVertical: 3,
    }}
  >
    {children}
  </Text>
)

export const Banner = ({
  tint,
  icon,
  children,
}: {
  tint: string
  icon?: number
  children: ReactNode
}) => (
  <View
    style={{
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: glass,
      borderRadius: 12,
      padding: space.sm,
    }}
  >
    {icon !== undefined && <Icon source={icon} size={24} />}
    <Text
      style={{ flexShrink: 1, color: tint, fontWeight: '800', fontSize: 16, textAlign: 'center' }}
    >
      {children}
    </Text>
  </View>
)

const noticeTint = { lap: color.connected, best: color.warning }

/** Passing news, only as wide as its text so it stays clear of the panels in the corners. NoticeVoice reads it out;
 * elsewhere than on iOS its text stays on the page, so this copy is hidden from screen readers. */
export const Notice = ({ notice, small }: { notice: RideNotice; small?: boolean }) => (
  <View
    pointerEvents="none"
    aria-hidden={Platform.OS !== 'ios'}
    style={{
      alignSelf: 'center',
      maxWidth: '100%',
      backgroundColor: glass,
      borderRadius: small ? 8 : 12,
      paddingHorizontal: small ? 8 : 12,
      paddingVertical: small ? 3 : space.sm,
    }}
  >
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{
        color: noticeTint[notice.kind],
        fontWeight: '800',
        fontSize: small ? 13 : 16,
        fontVariant: ['tabular-nums'],
      }}
    >
      {notice.text}
    </Text>
  </View>
)

/** Reads each notice out once. Stays mounted throughout, as `said` only changes with a new notice. */
export function NoticeVoice({ said }: { said: string }) {
  // React Native has no live regions on iOS.
  useEffect(() => {
    if (Platform.OS === 'ios' && said) AccessibilityInfo.announceForAccessibility(said)
  }, [said])
  if (Platform.OS === 'ios') return null
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
    >
      {said}
    </Text>
  )
}

/** Kept clear above a tall panel: the readouts, then the lap and Streak chips with a callout between them. */
const clearAbove = 96

/** A panel over the bottom of the scene that hides at most half of it. `tall` is for Recovery, whose buttons must show without scrolling. */
export const Sheet = ({ children, tall }: { children: ReactNode; tall?: boolean }) => (
  <View
    pointerEvents="box-none"
    style={{ position: 'absolute', top: 0, left: space.sm, right: space.sm, bottom: space.sm }}
  >
    {/* Gives way to the panel, but on a short screen never past what has to stay clear. */}
    <View
      pointerEvents="none"
      style={{ flexGrow: 1, flexShrink: 0, minHeight: tall ? clearAbove : 0 }}
    />
    <ScrollView
      style={{
        flexGrow: 0,
        maxHeight: tall ? '75%' : '50%',
        borderRadius: 18,
        backgroundColor: glass,
      }}
      contentContainerStyle={{
        padding: space.md,
        ...(tall && { paddingTop: space.xs }),
        gap: space.sm,
      }}
    >
      {children}
    </ScrollView>
  </View>
)

export function Pad({
  label,
  hint,
  on,
  tint,
  onHold,
}: {
  label: string
  hint: string
  on: boolean
  tint: string
  onHold: (on: boolean) => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Hold to ${label.toLowerCase()}`}
      onPressIn={() => onHold(true)}
      onPressOut={() => onHold(false)}
      style={{
        flex: 1,
        minHeight: 76,
        borderRadius: 16,
        backgroundColor: on ? tint : glass,
        borderWidth: 2,
        borderColor: tint,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: on ? color.onPrimary : tint, fontSize: 22, fontWeight: '900' }}>
        {label}
      </Text>
      <Text
        style={{ color: on ? color.onPrimary : color.secondary, fontSize: 12, fontWeight: '600' }}
      >
        {hint}
      </Text>
    </Pressable>
  )
}
