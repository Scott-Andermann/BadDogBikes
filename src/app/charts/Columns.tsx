// Upright columns over a run of periods, the latest one picked out: weekly Load.
import { Text, View } from 'react-native'
import { chart, color, space } from '../../design/theme'
import { ticks } from './geometry'
import { axisText } from './LineChart'

type Props = {
  /** Oldest first. Only the first and last labels are shown, under the ends of the axis. */
  columns: { label: string; value: number }[]
  format: (value: number) => string
  /** Of the plot. The labels sit below it. */
  height: number
  /** The screen reader's summary of the chart. */
  label: string
}

/** Room above the tallest column for its value. */
const headroom = 16

export function Columns({ columns, format, height, label }: Props) {
  const most = Math.max(0, ...columns.map((column) => column.value))
  const marks = ticks(0, most, 2)
  const rise = (value: number) => (Math.max(0, value) / (most || 1)) * (height - headroom)
  const gutter = Math.max(0, ...marks.map((mark) => format(mark).length)) * 7 + 9
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ height }}>
        {marks.map((mark) => (
          <View key={mark} style={{ position: 'absolute', left: 0, right: 0, bottom: rise(mark) }}>
            <View style={{ marginLeft: gutter, height: 1, backgroundColor: chart.grid }} />
            <Text
              maxFontSizeMultiplier={1}
              style={[
                axisText,
                { position: 'absolute', width: gutter - 5, bottom: -7, textAlign: 'right' },
              ]}
            >
              {format(mark)}
            </Text>
          </View>
        ))}
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'flex-end',
            marginLeft: gutter,
            gap: 2,
          }}
        >
          {columns.map(({ value }, i) => {
            // The latest also carries its number, so it doesn't rest on color.
            const latest = i === columns.length - 1
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                {latest && (
                  <Text
                    maxFontSizeMultiplier={1}
                    style={[axisText, { color: color.text, fontWeight: '700' }]}
                  >
                    {format(value)}
                  </Text>
                )}
                <View
                  style={{
                    width: '70%',
                    maxWidth: 24,
                    height: rise(value),
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: latest ? chart.rider : color.outline,
                  }}
                />
              </View>
            )
          })}
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginLeft: gutter,
          marginTop: space.xs,
        }}
      >
        <Text style={axisText}>{columns[0]?.label}</Text>
        {columns.length > 1 && <Text style={axisText}>{columns.at(-1)!.label}</Text>}
      </View>
    </View>
  )
}
