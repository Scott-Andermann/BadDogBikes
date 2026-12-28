// Turning down the Speed Trap sounds.
import { useRef, useState } from 'react'
import { PanResponder, Text, View } from 'react-native'
import { color, touch } from '../design/theme'
import { volumeAt, volumeSteps } from './trapVolume'
import { P } from './ui'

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
