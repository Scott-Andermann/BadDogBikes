import { useEffect, useRef, type ComponentRef } from 'react'
import { Animated, Platform, Pressable, View, type ScrollView } from 'react-native'
import { color, displayFont, radius } from '../design/theme'

const rowHeight = 46
const height = rowHeight * 2.75
const pad = (height - rowHeight) / 2

/** A picker wheel. The option in the middle is the chosen one. */
export function Wheel<T extends string>({
  label,
  options,
  value,
  tint,
  onChange,
}: {
  label: string
  options: readonly { id: T; name: string }[]
  value: T
  tint: string
  onChange: (id: T) => void
}) {
  const start = useRef(
    Math.max(
      0,
      options.findIndex(({ id }) => id === value),
    ),
  )
  const list = useRef<ComponentRef<typeof ScrollView>>(null)
  const y = useRef(new Animated.Value(start.current * rowHeight)).current
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const rest = (index: number) => list.current?.scrollTo({ y: index * rowHeight, animated: true })
  useEffect(() => {
    // `contentOffset` is for phones only; browsers need a scroll.
    if (Platform.OS === 'web')
      list.current?.scrollTo({ y: start.current * rowHeight, animated: false })
    return () => clearTimeout(settle.current)
  }, [])

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
    useNativeDriver: Platform.OS !== 'web',
    listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      const index = Math.max(
        0,
        Math.min(options.length - 1, Math.round(event.nativeEvent.contentOffset.y / rowHeight)),
      )
      const { id } = options[index]!
      if (id !== value) onChange(id)
      if (Platform.OS !== 'web') return
      // Browsers don't have snapToInterval.
      clearTimeout(settle.current)
      settle.current = setTimeout(() => rest(index), 140)
    },
  })

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        height,
        borderRadius: radius.control,
        backgroundColor: color.panel,
        overflow: 'hidden',
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 4,
          right: 4,
          top: pad,
          height: rowHeight,
          borderRadius: 10,
          borderWidth: 2,
          borderColor: tint,
          backgroundColor: color.raised,
        }}
      />
      <Animated.ScrollView
        ref={list}
        contentOffset={{ x: 0, y: start.current * rowHeight }}
        contentContainerStyle={{ paddingVertical: pad }}
        showsVerticalScrollIndicator={false}
        snapToInterval={rowHeight}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        {options.map(({ id, name }, i) => {
          const inputRange = [(i - 1) * rowHeight, i * rowHeight, (i + 1) * rowHeight]
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: id === value }}
              onPress={() => rest(i)}
              style={{
                height: rowHeight,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 12,
              }}
            >
              <Animated.Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  color: color.text,
                  fontFamily: displayFont,
                  fontSize: 19,
                  opacity: y.interpolate({
                    inputRange,
                    outputRange: [0.4, 1, 0.4],
                    extrapolate: 'clamp',
                  }),
                  transform: [
                    {
                      scale: y.interpolate({
                        inputRange,
                        outputRange: [0.85, 1, 0.85],
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                }}
              >
                {name}
              </Animated.Text>
            </Pressable>
          )
        })}
      </Animated.ScrollView>
    </View>
  )
}
