// Pieces drawn over the race scene, shared by Rides and the Ramp Test.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { routeTuning } from '../route/routeTuning'
import { trapApproach, trapView, type StopCue, type TrapRider } from '../route/speedTraps'
import { stopText, trapAnnouncement, trapBanner, type TrapTone } from './routeFormat'
import { Bar, Icon } from './ui'

export const glass = '#180F24D9' // panels over the scene

export type Cell = { label: string; value: string; tint: string; icon?: number }

/** The one data row on top of the race, with quit and optional pause buttons and an optional progress bar under it. */
export function DataRow({ cells, onQuit, onPause, quitLabel = 'Quit Ride (Forfeit)', pauseLabel = 'Pause Ride', children }: { cells: Cell[]; onQuit: () => void; onPause?: () => void; quitLabel?: string; pauseLabel?: string; children?: ReactNode }) {
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: glass }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs }}>
        {cells.map((cell, i) => (
          <View key={i} style={{ flexGrow: 1, flexShrink: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' }}>
              {cell.icon !== undefined && <Icon source={cell.icon} size={24} />}
              <Text numberOfLines={1} style={{ flexShrink: 1, color: color.secondary, fontSize: 12, fontWeight: '600' }}>{cell.label}</Text>
            </View>
            <Text numberOfLines={1} style={{ color: cell.tint, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 }}>{cell.value}</Text>
          </View>
        ))}
        {onPause && (
          <Pressable accessibilityRole="button" accessibilityLabel={pauseLabel} onPress={onPause} style={{ width: 40, height: 48, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 5, height: 18, borderRadius: 1, backgroundColor: color.text }} />
            <View style={{ width: 5, height: 18, borderRadius: 1, backgroundColor: color.text }} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={quitLabel} onPress={onQuit} style={{ width: 40, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color.secondary, fontSize: 18, fontWeight: '800' }}>✕</Text>
        </Pressable>
      </View>
      {children}
    </View>
  )
}

export const chipText = { color: color.text, fontWeight: '800', fontSize: 13 } as const

export const Chip = ({ children }: { children: ReactNode }) => (
  <Text style={{ ...chipText, backgroundColor: glass, borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3 }}>{children}</Text>
)

export const Banner = ({ tint, icon, children }: { tint: string; icon?: number; children: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: glass, borderRadius: 12, padding: space.sm }}>
    {icon !== undefined && <Icon source={icon} size={24} />}
    <Text style={{ flexShrink: 1, color: tint, fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{children}</Text>
  </View>
)

const trapColor: Record<TrapTone, string> = {
  info: color.warning, good: color.connected, bad: color.error,
}

function TrapStatus({ banner }: { banner: NonNullable<ReturnType<typeof trapBanner>> }) {
  const tint = trapColor[banner.tone]
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ color: tint, backgroundColor: color.background, borderColor: tint, borderWidth: 2, borderRadius: 14, overflow: 'hidden', paddingHorizontal: space.lg, paddingVertical: space.sm, fontSize: 22, fontWeight: '900', textAlign: 'center' }}>
        {banner.text}
      </Text>
    </View>
  )
}

function trapFeedback(rider: TrapRider) {
  const view = trapView(rider)
  const result = view.state === 'cleared' || view.state === 'busted'
  return { view, approach: result ? trapApproach(rider) : null }
}

export function TrapAnnouncements({ rider }: { rider: TrapRider | null }) {
  const feedback = rider && trapFeedback(rider)
  const announcement = feedback
    ? [trapAnnouncement(feedback.view), feedback.approach && trapAnnouncement(feedback.approach)].filter(Boolean).join(' ')
    : ''
  const [liveText, setLiveText] = useState('')
  const lastPosted = useRef('')
  useEffect(() => {
    if (lastPosted.current === announcement) return
    lastPosted.current = announcement
    if (Platform.OS === 'ios') {
      if (announcement) AccessibilityInfo.announceForAccessibilityWithOptions(announcement, { queue: true })
    } else {
      setLiveText(announcement)
    }
  }, [announcement])

  if (Platform.OS === 'ios') return null
  return (
    <Text accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      {liveText}
    </Text>
  )
}

export function TrapFeedback({ rider }: { rider: TrapRider }) {
  const { view, approach } = trapFeedback(rider)
  const banner = trapBanner(view)
  const nextBanner = approach && trapBanner(approach)
  return (
    <>
      {banner && <TrapStatus banner={banner} />}
      {nextBanner && <TrapStatus banner={nextBanner} />}
    </>
  )
}

/** When to stop pedaling, and how a repair is going, above the Dog where the eyes already are. The bike holds the phone, so it has to be seen. */
export function StopBlock({ cue, kmh }: { cue: StopCue; kmh: number }) {
  const { small, big, note, tone } = stopText(cue, kmh)
  const now = tone === 'bad'
  const tint = now ? color.onPrimary : tone === 'good' ? color.connected : color.warning
  const counting = cue.kind === 'soon' || (cue.kind === 'repair' && !cue.pedaling)
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: '17%', left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ minWidth: 220, alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: 20, borderWidth: 3, borderColor: now ? color.error : tint, backgroundColor: now ? color.error : glass }}>
        {small !== '' && <Text style={{ color: tint, fontSize: 18, fontWeight: '800' }}>{small}</Text>}
        <Text numberOfLines={1} style={{ color: tint, fontSize: counting ? 64 : 34, lineHeight: counting ? 68 : 42, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{big}</Text>
        <Text style={{ color: now ? color.onPrimary : color.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{note}</Text>
        {cue.kind === 'repair' && <View style={{ alignSelf: 'stretch', marginTop: space.xs }}><Bar value={routeTuning.repairSeconds - cue.seconds} max={routeTuning.repairSeconds} height={8} tint={now ? color.onPrimary : color.warning} /></View>}
      </View>
    </View>
  )
}

/** A panel over the bottom of the scene that hides at most half of it. `tall` is for Recovery, whose buttons must show without scrolling. */
export const Sheet = ({ children, tall }: { children: ReactNode; tall?: boolean }) => (
  <ScrollView style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, maxHeight: tall ? '75%' : '50%', borderRadius: 18, backgroundColor: glass }} contentContainerStyle={{ padding: space.md, gap: space.sm }}>
    {children}
  </ScrollView>
)

export function Pad({ label, hint, on, tint, onHold }: { label: string; hint: string; on: boolean; tint: string; onHold: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Hold to ${label.toLowerCase()}`} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)}
      style={{ flex: 1, minHeight: 76, borderRadius: 16, backgroundColor: on ? tint : glass, borderWidth: 2, borderColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: on ? color.onPrimary : tint, fontSize: 22, fontWeight: '900' }}>{label}</Text>
      <Text style={{ color: on ? color.onPrimary : color.secondary, fontSize: 12, fontWeight: '600' }}>{hint}</Text>
    </Pressable>
  )
}
