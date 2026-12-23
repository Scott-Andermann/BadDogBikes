import { useRef } from 'react'
import { Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { clampDifficulty, difficultyTuning } from '../racing/difficulty'
import { P, Step } from './ui'
import { glass, webKey } from './RideHud'

const { least, most } = difficultyTuning
const levels = Array.from({ length: most - least + 1 }, (_, i) => least + i)

/** Ten steps that take a tap or a drag, between − and + buttons. */
export function DifficultySlider({ value, onChange }: { value: number; onChange: (level: number) => void }) {
  const width = useRef(0)
  const pick = (level: number) => {
    const next = clampDifficulty(level)
    if (next !== value) onChange(next)
  }
  const touched = (x: number) => {
    if (width.current > 0) pick(Math.ceil((x / width.current) * levels.length) || least)
  }
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: color.panel, borderRadius: radius.control, padding: 4, minHeight: 56 }}>
      <Step label="Easier" glyph="−" disabled={value <= least} onPress={() => pick(value - 1)} />
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Difficulty"
        accessibilityValue={{ min: least, max: most, now: value }}
        // react-native-web reads only the aria props.
        aria-valuemin={least}
        aria-valuemax={most}
        aria-valuenow={value}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => pick(value + (nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => { width.current = e.nativeEvent.layout.width }}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => touched(e.nativeEvent.locationX)}
        onResponderMove={(e) => touched(e.nativeEvent.locationX)}
        style={{ flex: 1, height: 48, justifyContent: 'center', gap: 4 }}
      >
        {/* Nothing inside takes the touch, so locationX is always measured from the track. */}
        <View pointerEvents="none" style={{ gap: 4 }}>
          <P style={{ textAlign: 'center', fontWeight: '800', fontVariant: ['tabular-nums'] }}>{value}</P>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {levels.map((level) => (
              <View key={level} style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: level <= value ? color.primary : color.raised }} />
            ))}
          </View>
        </View>
      </View>
      <Step label="Harder" glyph="+" disabled={value >= most} onPress={() => pick(value + 1)} />
    </View>
  )
}

/** The level during a Race, small enough to sit over the scene. Locked near the finish. */
export function DifficultyControl({ value, locked, onStep }: { value: number; locked: boolean; onStep: (by: 1 | -1) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: glass, borderRadius: radius.control, padding: 4 }}>
      <Step label={`Easier${webKey('[')}`} glyph="−" disabled={locked || value <= least} onPress={() => onStep(-1)} />
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Difficulty ${value}${locked ? ', locked' : ''}`} style={{ alignItems: 'center', minWidth: 64 }}>
        <Text style={{ color: color.text, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value}</Text>
        <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '700' }}>{locked ? 'Locked' : 'Difficulty'}</Text>
      </View>
      <Step label={`Harder${webKey(']')}`} glyph="+" disabled={locked || value >= most} onPress={() => onStep(1)} />
    </View>
  )
}
