import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { bikeBox, drawTarget, segments, type Segment } from './bikeDrawing'
import { observeReducedMotion } from './useReducedMotion'

const native = Platform.OS !== 'web'
const stroke = 5
const frameLight = color.primary
const wheelLight = '#54DDF0'

/**
 * Covers the stage while the 3D scene loads: a neon bike that draws itself, then pulses.
 * Once `leaving`, it fades to show the scene behind it and calls `onGone`.
 */
export function NeonBike({
  loading,
  leaving,
  onGone,
}: {
  loading?: { share: number | null; done: boolean }
  leaving: boolean
  onGone: () => void
}) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  // Unset until the phone has answered, so nothing moves or jumps to the finished bike before then.
  const [still, setStill] = useState<boolean | null>(null)
  useEffect(() => observeReducedMotion(setStill), [])
  const drawn = useRef(new Animated.Value(0)).current
  const glow = useRef(new Animated.Value(1)).current
  const curtain = useRef(new Animated.Value(1)).current
  const [complete, setComplete] = useState(false)
  // A scene that is ready finishes the drawing as it fades: it no longer reports a download to follow.
  const { to, ms } = leaving ? { to: 1, ms: 400 } : drawTarget(Platform.OS === 'web', loading)

  useEffect(() => {
    if (still === null) return
    if (still) return drawn.setValue(1)
    // The line never goes back, even when a download's first figure is behind the clock that stood in for it.
    drawn.stopAnimation((now) => {
      Animated.timing(drawn, {
        toValue: Math.max(now, to),
        duration: ms,
        easing: Easing.linear,
        useNativeDriver: native,
      }).start(({ finished }) => {
        if (finished && to === 1) setComplete(true)
      })
    })
  }, [to, ms, still])

  useEffect(() => {
    if (!complete || still !== false) return
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 0.55, duration: 700, useNativeDriver: native }),
        Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: native }),
      ]),
    )
    pulse.start()
    return () => pulse.stop()
  }, [complete, still])

  useEffect(() => {
    if (!leaving) return
    if (still) return onGone()
    Animated.timing(curtain, { toValue: 0, duration: 400, useNativeDriver: native }).start(
      ({ finished }) => {
        if (finished) onGone()
      },
    )
  }, [leaving])

  const scale = Math.min(
    (size.width - space.lg * 2) / bikeBox.width,
    (size.height * 0.6) / bikeBox.height,
    1.6,
  )
  const percent = loading?.share == null ? undefined : Math.round(loading.share * 100)

  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading the 3D scene"
      accessibilityValue={percent === undefined ? undefined : { min: 0, max: 100, now: percent }}
      // react-native-web does not pass accessibilityValue on.
      aria-valuemin={percent === undefined ? undefined : 0}
      aria-valuemax={percent === undefined ? undefined : 100}
      aria-valuenow={percent}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.md,
          backgroundColor: '#231733',
          opacity: curtain,
        },
      ]}
    >
      {scale > 0 && (
        <View style={{ width: bikeBox.width * scale, height: bikeBox.height * scale }}>
          {segments.map((s, i) => (
            <Tube key={i} segment={s} scale={scale} light="#3B2B50" />
          ))}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: glow }]}>
            {segments.map((s, i) => (
              <Tube
                key={i}
                segment={s}
                scale={scale}
                light={s.wheel ? wheelLight : frameLight}
                drawn={drawn}
              />
            ))}
          </Animated.View>
        </View>
      )}
      <Text style={{ color: color.text, fontSize: 15, fontWeight: '700' }}>
        Warming up…{still && percent !== undefined ? ` ${percent}%` : ''}
      </Text>
    </Animated.View>
  )
}

/** One straight piece of tube, growing from its first point as the drawing passes it. Without `drawn` it is unlit glass. */
function Tube({
  segment,
  scale,
  light,
  drawn,
}: {
  segment: Segment
  scale: number
  light: string
  drawn?: Animated.Value
}) {
  const { x1, y1, x2, y2, start, end } = segment
  const length = Math.hypot(x2 - x1, y2 - y1) * scale
  const half = stroke / 2
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: (x1 - bikeBox.x) * scale - half,
        top: (y1 - bikeBox.y) * scale - half,
        width: length + stroke,
        height: stroke,
        borderRadius: half,
        backgroundColor: light,
        transformOrigin: `${half}px ${half}px`,
        ...(drawn && {
          boxShadow: `0 0 9px ${light}`,
          opacity: drawn.interpolate({
            inputRange: [start, start + 0.001],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
        }),
        transform: [
          { rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` },
          ...(drawn
            ? [
                {
                  scaleX: drawn.interpolate({
                    inputRange: [start, end],
                    outputRange: [0, 1],
                    extrapolate: 'clamp',
                  }),
                },
              ]
            : []),
        ],
      }}
    />
  )
}
