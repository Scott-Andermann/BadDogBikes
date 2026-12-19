import { Pressable, Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import type { RouteLayout } from '../race/routes'
import { formatKm, formatTime } from './routeFormat'
import { Button, H, P, Panel } from './ui'

const kgRange = { min: 35, max: 180 } as const

type Props = {
  routes: RouteLayout[]
  /** Best finish time in seconds, by Route id. */
  bests: Record<string, number>
  riderKg: number
  onWeight: (kg: number) => void
  onRide: (routeId: string) => void
}

export function RoutesPanel({ routes, bests, riderKg, onWeight, onRide }: Props) {
  return (
    <Panel>
      <H size="sub">Routes</H>
      <P dim>Ride a real road against the clock. Slopes, weight and Speed Traps all count. Quitting keeps your Rep for the riding, with no finish time.</P>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <View style={{ flexShrink: 1 }}>
          <P style={{ fontWeight: '700' }}>Rider weight</P>
          <P dim style={{ fontSize: 13 }}>Heavier climbs slower</P>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Step label="Lower weight by 1 kg" glyph="−" disabled={riderKg <= kgRange.min} onPress={() => onWeight(riderKg - 1)} />
          <Text accessibilityLabel={`${riderKg} kilograms`} style={{ color: color.text, fontSize: 20, fontWeight: '800', minWidth: 72, textAlign: 'center' }}>{riderKg} kg</Text>
          <Step label="Raise weight by 1 kg" glyph="+" disabled={riderKg >= kgRange.max} onPress={() => onWeight(riderKg + 1)} />
        </View>
      </View>

      {routes.length === 0 && <P dim>No Routes yet. They appear here once a GPX file is imported.</P>}
      {routes.map((route) => {
        const best = bests[route.id]
        return (
          <View key={route.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.raised, borderRadius: radius.control, padding: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>{route.name}</Text>
              <Text style={{ color: color.secondary, fontSize: 14 }}>{formatKm(route.lengthMeters)} · {Math.round(route.climbMeters)} m climb{route.traps.length > 0 ? ` · ${route.traps.length} Speed Trap${route.traps.length > 1 ? 's' : ''}` : ''}</Text>
              <Text style={{ color: best === undefined ? color.secondary : color.warning, fontSize: 14, fontWeight: '700' }}>{best === undefined ? 'No time yet' : `Best ${formatTime(best)}`}</Text>
            </View>
            <Button label="Ride" onPress={() => onRide(route.id)} style={{ paddingHorizontal: space.lg }} />
          </View>
        )
      })}
    </Panel>
  )
}

function Step({ label, glyph, disabled, onPress }: { label: string; glyph: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: radius.control, borderWidth: 1.5, borderColor: color.outline, backgroundColor: pressed ? color.raised : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 })}>
      <Text style={{ color: color.text, fontSize: 24, fontWeight: '700' }}>{glyph}</Text>
    </Pressable>
  )
}
