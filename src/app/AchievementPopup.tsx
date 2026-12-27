// "Achievement unlocked": a trophy that pops in, opens into a pill and folds away again.
import { useContext, useEffect, useState } from 'react'
import { Animated, Easing, Platform, Text, useWindowDimensions, View } from 'react-native'
import { color, space } from '../design/theme'
import { achievement, type AchievementId } from './achievements'
import { AchievementPopupsContext, popupMs } from './achievementPopups'
import { NoticeVoice } from './RideHud'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { useTrapSounds } from './useTrapSounds'

const height = 60
const widest = 360

/** Drawn, so it looks the same everywhere. */
export function Trophy({ size, tint }: { size: number; tint: string }) {
  const u = size / 32
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          position: 'absolute',
          top: 6 * u,
          width: 28 * u,
          height: 11 * u,
          borderWidth: 2.5 * u,
          borderColor: tint,
          borderRadius: 6 * u,
        }}
      />
      <View
        style={{
          width: 18 * u,
          height: 16 * u,
          backgroundColor: tint,
          borderBottomLeftRadius: 9 * u,
          borderBottomRightRadius: 9 * u,
        }}
      />
      <View style={{ width: 4 * u, height: 5 * u, backgroundColor: tint }} />
      <View
        style={{ width: 14 * u, height: 3.5 * u, backgroundColor: tint, borderRadius: 1 * u }}
      />
    </View>
  )
}

/** Stays mounted, so screen readers hear each one. `chime` plays once for each. */
export function AchievementPopup({
  id,
  chime,
  still,
}: {
  id: AchievementId | null
  chime: () => void
  still: boolean
}) {
  const { popups } = useContext(AchievementPopupsContext)
  const shown = id && achievement(id)
  useEffect(() => {
    if (id && popups.announce(id)) chime()
  }, [id])
  return (
    <>
      <NoticeVoice said={shown ? `Achievement unlocked. ${shown.name}. ${shown.rep} Rep.` : ''} />
      {shown && <Pill key={shown.id} name={shown.name} rep={shown.rep} still={still} />}
    </>
  )
}

const move = (value: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(value, {
    toValue,
    duration,
    easing: Easing.out(Easing.cubic),
    useNativeDriver: false,
  })

function Pill({ name, rep, still }: { name: string; rep: number; still: boolean }) {
  const [pop] = useState(() => new Animated.Value(0))
  const [open] = useState(() => new Animated.Value(still ? 1 : 0))
  const width = Math.min(widest, useWindowDimensions().width - 2 * space.sm)
  useEffect(() => {
    const playing = still
      ? Animated.sequence([move(pop, 1, 250), Animated.delay(popupMs - 500), move(pop, 0, 250)])
      : Animated.sequence([
          Animated.spring(pop, {
            toValue: 1,
            friction: 5,
            tension: 120,
            useNativeDriver: false,
            restDisplacementThreshold: 0.05,
            restSpeedThreshold: 0.05,
          }),
          move(open, 1, 350),
          Animated.delay(popupMs - 1700),
          move(open, 0, 300),
          move(pop, 0, 200),
        ])
    playing.start()
    return () => playing.stop()
  }, [])
  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden={Platform.OS !== 'ios'}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        alignSelf: 'center',
        height,
        borderRadius: height / 2,
        overflow: 'hidden',
        backgroundColor: color.panel,
        borderWidth: 2,
        borderColor: color.warning,
        width: open.interpolate({ inputRange: [0, 1], outputRange: [height, width] }),
        ...(still ? { opacity: pop } : { transform: [{ scale: pop }] }),
      }}
    >
      <View
        style={{
          width: width - 4,
          height: height - 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
        }}
      >
        <View
          style={{
            width: height - 4,
            height: height - 4,
            borderRadius: height / 2,
            backgroundColor: color.warning,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Trophy size={34} tint={color.onPrimary} />
        </View>
        <Animated.View style={{ flex: 1, paddingRight: space.lg, opacity: open }}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={{ color: color.secondary, fontSize: 13, fontWeight: '700' }}
          >
            Achievement unlocked
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
            style={{ color: color.text, fontSize: 16, fontWeight: '800' }}
          >
            {rep.toLocaleString()} Rep · {name}
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  )
}

/** On the summary, for everything the Ride couldn't show. */
export function SummaryPopups() {
  const { popups, sounds } = useContext(AchievementPopupsContext)
  const still = useReducedMotion()
  const { chime } = useTrapSounds(sounds, false)
  const [id, setId] = useState<AchievementId | null>(null)
  useEffect(() => {
    const look = () => setId(popups.view(performance.now(), false))
    const timer = setInterval(look, 200)
    return () => {
      clearInterval(timer)
      popups.drop()
    }
  }, [])
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.md }}
    >
      <AchievementPopup id={id} chime={chime} still={still} />
    </View>
  )
}
