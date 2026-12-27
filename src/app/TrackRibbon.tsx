import { memo, useEffect, useMemo, useRef } from 'react'
import { Animated, Easing, Platform, View } from 'react-native'
import { color } from '../design/theme'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { courseOutline } from '../race/courseOutline'
import type { RaceTrackId } from '../race/protocol'

const thickness = 10
const turnMs = 50_000
/** Straight pieces marked as the start line. */
const startPieces = 5

/** The course as a thick ribbon lying on its side, turning slowly. `size` is the width it may fill. */
export const TrackRibbon = memo(function TrackRibbon({
  id,
  tint,
  startTint,
  size,
}: {
  id: RaceTrackId
  tint: string
  startTint: string
  size: number
}) {
  const still = useReducedMotion()
  const turn = useRef(new Animated.Value(0.06)).current
  useEffect(() => {
    if (still) return
    const spin = Animated.loop(
      Animated.timing(turn, {
        toValue: 1.06,
        duration: turnMs,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }),
    )
    spin.start()
    return () => spin.stop()
  }, [still])
  const rotateZ = turn.interpolate({ inputRange: [0, 2], outputRange: ['0deg', '720deg'] })

  const pieces = useMemo(() => {
    const { points, closed } = courseOutline(id)
    const radius = size / 2 - thickness
    const at = (i: number) => ({
      x: size / 2 + points[i % points.length]!.x * radius,
      y: size / 2 + points[i % points.length]!.y * radius,
    })
    return Array.from({ length: closed ? points.length : points.length - 1 }, (_, i) => {
      const [a, b] = [at(i), at(i + 1)]
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        length: Math.hypot(b.x - a.x, b.y - a.y),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      }
    })
  }, [id, size])

  const layer = (
    key: string,
    drop: number,
    width: number,
    fill: (i: number) => string,
    opacity = 1,
  ) => (
    <Animated.View
      key={key}
      style={{
        position: 'absolute',
        width: size,
        height: size,
        opacity,
        transform: [{ translateY: drop }, { perspective: 900 }, { rotateX: '56deg' }, { rotateZ }],
      }}
    >
      {pieces.map((p, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: p.x - (p.length + width) / 2,
            top: p.y - width / 2,
            width: p.length + width,
            height: width,
            borderRadius: width / 2,
            backgroundColor: fill(i),
            transform: [{ rotate: `${p.angle}rad` }],
          }}
        />
      ))}
    </Animated.View>
  )

  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Course map"
      style={{ width: size, height: size }}
    >
      {layer('edge', 9, thickness + 7, () => color.background)}
      {[8, 5, 2].map((drop) => layer(`side${drop}`, drop, thickness, () => tint, 0.5))}
      {layer('top', 0, thickness, (i) => (i < startPieces ? startTint : tint))}
    </View>
  )
})
