import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useEventListener } from 'expo'
import { useVideoPlayer, VideoView } from 'expo-video'
import { color, radius, space } from '../design/theme'
import { useRaceHost } from '../race/RaceHost'
import { introIsOver, introTiming } from './introTiming'

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const source = require('../../assets/runtime/intro-video/v1/intro.mp4')

/**
 * The launch film, drawn over the app while Unity starts behind it. It ends on the empty garage
 * and repeats that part until the 3D scene takes over. A tap skips it.
 */
export function IntroFilm({ waitForScene, onDone }: { waitForScene: boolean; onDone: () => void }) {
  const { renderer } = useRaceHost()
  const { width, height } = useWindowDimensions()
  const [plays, setPlays] = useState(false)
  const [ended, setEnded] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const opacity = useRef(new Animated.Value(1)).current
  const over = introIsOver({
    ended,
    dismissed,
    sceneLoading: waitForScene && renderer === 'loading',
  })

  useEffect(() => {
    // The film is portrait and full of motion, so it only plays where both suit the rider.
    const start = (reducedMotion: boolean) =>
      reducedMotion || width > height ? setDismissed(true) : setPlays(true)
    AccessibilityInfo.isReduceMotionEnabled().then(start, () => start(false))
    const giveUp = setTimeout(() => setDismissed(true), introTiming.giveUpMs)
    return () => clearTimeout(giveUp)
  }, [])

  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (!over) return
    Animated.timing(opacity, {
      toValue: 0,
      duration: introTiming.fadeMs,
      useNativeDriver: true,
    }).start(() => done.current())
  }, [over, opacity])

  return (
    <Animated.View
      accessibilityViewIsModal
      pointerEvents={over ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, { backgroundColor: color.primary, opacity }]}
    >
      {plays && <Film onEnd={() => setEnded(true)} onError={() => setDismissed(true)} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip intro"
        onPress={() => setDismissed(true)}
        style={[
          StyleSheet.absoluteFill,
          { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: space.xxl * 2 },
        ]}
      >
        {plays && (
          <View
            style={{
              backgroundColor: '#180F24CC',
              borderRadius: radius.control,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
            }}
          >
            <Text style={{ color: color.text, fontSize: 14 }}>Tap to skip</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  )
}

function Film({ onEnd, onError }: { onEnd: () => void; onError: () => void }) {
  const player = useVideoPlayer(source, (p) => {
    p.audioMixingMode = 'mixWithOthers' // The rider's own music keeps playing.
    p.play()
  })
  useEventListener(player, 'playToEnd', () => {
    onEnd()
    player.muted = true
    player.currentTime = introTiming.loopFromSeconds
    player.play()
  })
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError()
  })
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView" // Android can't fade the default surface.
    />
  )
}
