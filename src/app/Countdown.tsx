import { useEffect, useRef } from 'react'
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native'
import { color, displayFont } from '../design/theme'

const native = Platform.OS !== 'web'
const pad = { width: 190, height: 158 }
/** Each toe's middle, from the middle of the pad, and its size and tilt. */
const toes = [
  { x: -104, y: -72, size: 54, tilt: -28 },
  { x: -40, y: -122, size: 62, tilt: -8 },
  { x: 40, y: -122, size: 62, tilt: 8 },
  { x: 104, y: -72, size: 54, tilt: 28 },
]

/** A paw stamps down with each second, left then right, and bursts apart on GO! Mount it with `key={value}`. */
export function Countdown({ value, still }: { value: number | 'GO!'; still: boolean }) {
  const go = value === 'GO!'
  const tint = go ? color.connected : value <= 3 ? color.warning : color.primary
  const lean = go ? 0 : value % 2 === 0 ? -12 : 12
  const stamp = useRef(new Animated.Value(still ? 1 : 0)).current
  const splash = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (still) {
      stamp.setValue(1)
      splash.setValue(0)
      return
    }
    const moves = Animated.parallel([
      Animated.spring(stamp, { toValue: 1, speed: 22, bounciness: 14, useNativeDriver: native }),
      Animated.timing(splash, {
        toValue: 1,
        duration: go ? 900 : 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: native,
      }),
    ])
    moves.start()
    return () => moves.stop()
  }, [go, splash, stamp, still])

  const between = (from: number, to: number, of = stamp) =>
    of.interpolate({ inputRange: [0, 1], outputRange: [from, to] })
  const rotation = stamp.interpolate({
    inputRange: [0, 1],
    outputRange: [`${lean * 3}deg`, `${lean}deg`],
  })
  const fly = go && !still ? 1.9 : 0

  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLiveRegion="assertive"
      accessibilityLabel={String(value)}
      style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
    >
      {!still && (
        <Animated.View
          style={{
            position: 'absolute',
            width: 300,
            height: 300,
            borderRadius: 150,
            borderWidth: 10,
            borderColor: tint,
            opacity: between(0.8, 0, splash),
            transform: [{ scale: between(0.5, go ? 2.4 : 1.5, splash) }],
          }}
        />
      )}
      <Animated.View
        style={{
          opacity: stamp.interpolate({
            inputRange: [0, 0.25],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          transform: [{ scale: between(1.9, 1) }, { rotate: rotation }],
        }}
      >
        <View
          style={{
            width: pad.width,
            height: pad.height,
            marginTop: 90,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {toes.map((toe, i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: pad.width / 2 + toe.x - toe.size / 2,
                top: pad.height / 2 + toe.y - toe.size * 0.65,
                width: toe.size,
                height: toe.size * 1.3,
                borderRadius: toe.size / 2,
                backgroundColor: tint,
                opacity: fly ? between(1, 0, splash) : 1,
                transform: [
                  { translateX: between(0, toe.x * fly, splash) },
                  { translateY: between(0, toe.y * fly, splash) },
                  { rotate: `${toe.tilt}deg` },
                ],
              }}
            />
          ))}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: tint,
                borderTopLeftRadius: 95,
                borderTopRightRadius: 95,
                borderBottomLeftRadius: 66,
                borderBottomRightRadius: 66,
              },
            ]}
          />
          {/* Level, however the paw leans. */}
          <Text
            style={{
              color: color.onPrimary,
              fontFamily: displayFont,
              fontSize: go ? 72 : 112,
              lineHeight: go ? 86 : 130,
              transform: [{ rotate: `${-lean}deg` }],
            }}
          >
            {value}
          </Text>
        </View>
      </Animated.View>
    </View>
  )
}
