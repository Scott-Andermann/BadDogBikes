// Muting and turning down the Speed Trap sounds: the button on the ride screen and the slider in Settings.
import { useRef, useState } from 'react'
import { PanResponder, Pressable, Text, View } from 'react-native'
import { color, touch } from '../design/theme'
import { glass } from './RideHud'
import { volumeAt, volumeSteps } from './trapVolume'
import { P } from './ui'

/** Always on the ride screen, clear of the Dog, the top panels and the controls at the bottom. */
export function SpeakerButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const tint = on ? color.text : color.secondary
  const wave = (size: number) =>
    ({
      position: 'absolute',
      left: 24 - size / 2,
      top: 14 - size / 2,
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2.5,
      borderColor: 'transparent',
      borderRightColor: tint,
    }) as const
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel="Speed Trap sounds"
      onPress={onPress}
      style={{
        position: 'absolute',
        right: 8,
        top: '46%',
        width: 56,
        height: 56,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: tint,
        backgroundColor: glass,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 34, height: 28 }}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 9,
            width: 7,
            height: 10,
            backgroundColor: tint,
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: 2,
            top: 2,
            borderTopWidth: 12,
            borderBottomWidth: 12,
            borderRightWidth: 13,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderRightColor: tint,
          }}
        />
        {on ? (
          <>
            <View style={wave(11)} />
            <View style={wave(21)} />
          </>
        ) : (
          ['45deg', '-45deg'].map((rotate) => (
            <View
              key={rotate}
              style={{
                position: 'absolute',
                left: 18,
                top: 12.5,
                width: 16,
                height: 3,
                borderRadius: 1.5,
                backgroundColor: tint,
                transform: [{ rotate }],
              }}
            />
          ))
        )}
      </View>
    </Pressable>
  )
}

/** `onDone` gets the volume once the rider lets go. */
export function VolumeSlider({
  value,
  onDone,
}: {
  value: number
  onDone: (volume: number) => void
}) {
  const [dragged, setDragged] = useState<number | null>(null)
  const width = useRef(1)
  const from = useRef(0)
  const latest = useRef(onDone)
  latest.current = onDone
  const [drag] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        from.current = e.nativeEvent.locationX
        setDragged(volumeAt(from.current / width.current))
      },
      onPanResponderMove: (_, { dx }) => setDragged(volumeAt((from.current + dx) / width.current)),
      onPanResponderRelease: (_, { dx }) => {
        setDragged(null)
        latest.current(volumeAt((from.current + dx) / width.current))
      },
      onPanResponderTerminate: () => setDragged(null),
    }),
  )
  const shown = dragged ?? value
  const percent = Math.round(shown * 100)
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <P>Volume</P>
        <Text style={{ color: color.secondary, fontSize: 17, fontVariant: ['tabular-nums'] }}>
          {percent}%
        </Text>
      </View>
      <View
        {...drag.panHandlers}
        onLayout={(e) => {
          width.current = Math.max(1, e.nativeEvent.layout.width)
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Speed Trap sound volume"
        accessibilityValue={{ min: 5, max: 100, now: percent, text: `${percent}%` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onDone(volumeAt(value + (nativeEvent.actionName === 'increment' ? 2 : -2) / volumeSteps))
        }
        style={{ height: touch.minimum, justifyContent: 'center' }}
      >
        <View
          pointerEvents="none"
          style={{ height: 8, borderRadius: 4, backgroundColor: color.raised }}
        >
          <View
            style={{
              width: `${percent}%`,
              height: 8,
              borderRadius: 4,
              backgroundColor: color.connected,
            }}
          />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${percent}%`,
            width: 28,
            height: 28,
            marginLeft: -14,
            borderRadius: 14,
            backgroundColor: color.text,
          }}
        />
      </View>
    </View>
  )
}
