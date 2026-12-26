// Horizontal bars, one a row: time in zones.
import { Text, View, type TextStyle } from 'react-native'
import { chart, color, space } from '../../design/theme'

type Props = {
  rows: { label: string; value: number }[]
  format: (value: number) => string
}

const text: TextStyle = { color: color.text, fontSize: 13, fontVariant: ['tabular-nums'] }

export function BarRows({ rows, format }: Props) {
  const most = Math.max(0, ...rows.map((row) => row.value))
  return (
    <View>
      {rows.map(({ label, value }) => (
        <View
          key={label}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 3 }}
        >
          <Text style={[text, { width: 104 }]}>{label}</Text>
          <View style={{ flex: 1 }}>
            {value > 0 && (
              <View
                style={{
                  width: `${(value / most) * 100}%`,
                  minWidth: 2,
                  height: 12,
                  borderTopRightRadius: 4,
                  borderBottomRightRadius: 4,
                  backgroundColor: chart.rider,
                }}
              />
            )}
          </View>
          <Text style={[text, { minWidth: 46, textAlign: 'right' }]}>{format(value)}</Text>
        </View>
      ))}
    </View>
  )
}
