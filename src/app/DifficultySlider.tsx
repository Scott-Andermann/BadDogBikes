import { useRef } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { clampDifficulty, difficultyTuning } from '../racing/difficulty'
import { P, Step } from './ui'
import { webKey } from './RideHud'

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

/** The level during a Race, small enough for the top row of the Race screen. Locked near the finish. */
export function DifficultyControl({ value, locked, onStep }: { value: number; locked: boolean; onStep: (by: 1 | -1) => void }) {
  const button = (by: 1 | -1, label: string, glyph: string, disabled: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => onStep(by)}
      style={({ pressed }) => ({ width: 36, height: 48, borderRadius: radius.control, backgroundColor: pressed ? color.raised : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 })}>
      <Text style={{ color: color.text, fontSize: 24, fontWeight: '700' }}>{glyph}</Text>
    </Pressable>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: space.xs }}>
      {button(-1, `Easier${webKey('[')}`, '−', locked || value <= least)}
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Difficulty ${value}${locked ? ', locked' : ''}`} style={{ alignItems: 'center', minWidth: 52 }}>
        <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '600' }}>{locked ? 'Locked' : 'Difficulty'}</Text>
        <Text style={{ color: color.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
      {button(1, `Harder${webKey(']')}`, '+', locked || value >= most)}
    </View>
  )
}
