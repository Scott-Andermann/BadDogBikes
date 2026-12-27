// The small pieces the Ride detail panels share.
import type { ReactNode } from 'react'
import { Text, View, type TextStyle } from 'react-native'
import { color, space } from '../../design/theme'
import { Cross } from '../charts/LineChart'

export const Small = ({ children, style }: { children: ReactNode; style?: TextStyle }) => (
  <Text style={[{ color: color.secondary, fontSize: 13 }, style]}>{children}</Text>
)

/** What a table shows where nothing was measured. */
export const missing = '–'

type Column = { head: string; cells: ReactNode[]; /** Share of the width. */ flex?: number }

/** The first column is on the left, the rest are numbers on the right. */
export function Table({ columns }: { columns: Column[] }) {
  const line = (cells: ReactNode[], key: number, head?: boolean) => (
    <View
      key={key}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        paddingVertical: head ? space.xs : 7,
        ...(!head && { borderTopWidth: 1, borderTopColor: color.raised }),
      }}
    >
      {cells.map((cell, i) => (
        <Text
          key={i}
          style={{
            flex: columns[i]!.flex ?? 1,
            textAlign: i ? 'right' : 'left',
            color: head ? color.secondary : color.text,
            fontSize: 13,
            fontWeight: head ? '500' : '400',
            fontVariant: ['tabular-nums'],
          }}
        >
          {cell}
        </Text>
      ))}
    </View>
  )
  return (
    <View>
      {line(
        columns.map(({ head }) => head),
        0,
        true,
      )}
      {columns[0]!.cells.map((_, i) =>
        line(
          columns.map(({ cells }) => cells[i]),
          i + 1,
        ),
      )}
    </View>
  )
}

export type KeyItem = { label: string; tint?: string; shape?: 'line' | 'dashes' | 'dot' | 'cross' }

/** Says in words what each line and mark of a chart is. */
export function Key({ items }: { items: KeyItem[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2 }}>
      {items.map(({ label, tint = color.text, shape }) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {shape === 'line' && <View style={{ width: 16, height: 2, backgroundColor: tint }} />}
          {shape === 'dashes' && (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[0, 1].map((i) => (
                <View key={i} style={{ width: 6, height: 2, backgroundColor: tint }} />
              ))}
            </View>
          )}
          {shape === 'dot' && (
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} />
          )}
          {shape === 'cross' && (
            <View style={{ width: 12, height: 12 }}>
              <Cross x={6} y={6} tint={tint} />
            </View>
          )}
          <Text style={{ color: color.secondary, fontSize: 12 }}>{label}</Text>
        </View>
      ))}
    </View>
  )
}
