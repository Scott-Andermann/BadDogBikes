import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { maxLaps, type RouteLayout } from '../race/routes'
import { routeBestKey } from './profile'
import { formatKm, formatLaps, formatTime } from './routeFormat'
import { Button, H, P, Panel } from './ui'

const kgRange = { min: 35, max: 180 } as const

type Props = {
  routes: RouteLayout[]
  /** Best finish time in seconds, by `routeBestKey`. */
  bests: Record<string, number>
  riderKg: number
  onWeight: (kg: number) => void
  onRide: (routeId: string, laps: number) => void
}

export function RoutesPanel({ routes, bests, riderKg, onWeight, onRide }: Props) {
  const [chosen, setChosen] = useState<Record<string, number>>({})
  return (
    <Panel>
      <H size="sub">Routes</H>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <View style={{ flexShrink: 1 }}>
          <P style={{ fontWeight: '700' }}>Rider weight</P>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Step label="Lower weight by 1 kg" glyph="−" disabled={riderKg <= kgRange.min} onPress={() => onWeight(riderKg - 1)} />
          <Text accessibilityLabel={`${riderKg} kilograms`} style={{ color: color.text, fontSize: 20, fontWeight: '800', minWidth: 72, textAlign: 'center' }}>{riderKg} kg</Text>
          <Step label="Raise weight by 1 kg" glyph="+" disabled={riderKg >= kgRange.max} onPress={() => onWeight(riderKg + 1)} />
        </View>
      </View>

      {routes.length === 0 && <P dim>No Routes yet. They appear here once a GPX file is imported.</P>}
      {routes.map((route) => {
        const laps = chosen[route.id] ?? 1
        const most = maxLaps(route)
        const choose = (n: number) => setChosen({ ...chosen, [route.id]: n })
        const best = bests[routeBestKey(route.id, laps)]
        return (
          <View key={route.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.raised, borderRadius: radius.control, padding: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>{route.name}</Text>
              {route.id === 'route-hairpin-hill' && <P dim style={{ fontSize: 13 }}>Synthetic demo</P>}
              <Text style={{ color: color.secondary, fontSize: 14 }}>{formatKm(route.lengthMeters * laps)} · {Math.round(route.climbMeters * laps)} m climb{route.traps.length > 0 ? ` · ${route.traps.length} Speed Trap${route.traps.length > 1 ? 's' : ''}${route.loop ? ' a lap' : ''}` : ''}</Text>
              <Text style={{ color: best === undefined ? color.secondary : color.warning, fontSize: 14, fontWeight: '700' }}>{best === undefined ? 'No time yet' : `Best ${formatTime(best)}`}{laps > 1 ? ` · ${formatLaps(laps)}` : ''}</Text>
              {most > 1 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm }}>
                  <Step label={`One lap fewer of ${route.name}`} glyph="−" disabled={laps <= 1} onPress={() => choose(laps - 1)} />
                  <Text style={{ color: color.text, fontSize: 17, fontWeight: '800', minWidth: 64, textAlign: 'center' }}>{formatLaps(laps)}</Text>
                  <Step label={`One lap more of ${route.name}`} glyph="+" disabled={laps >= most} onPress={() => choose(laps + 1)} />
                </View>
              )}
            </View>
            <Button label="Ride" onPress={() => onRide(route.id, laps)} style={{ paddingHorizontal: space.lg }} />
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
