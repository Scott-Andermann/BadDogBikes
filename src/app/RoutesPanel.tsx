import { Pressable, Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { maxLaps, type RouteLayout } from '../race/routes'
import { routeBestKey } from './profile'
import { formatKm, formatLaps, formatTime } from './routeFormat'
import { P, Panel } from './ui'

const kgRange = { min: 35, max: 180 } as const

type Props = {
  routes: RouteLayout[]
  /** Best finish time in seconds, by `routeBestKey`. */
  bests: Record<string, number>
  riderKg: number
  onWeight: (kg: number) => void
  selectedId: string | null
  onSelect: (routeId: string) => void
  /** Laps of the selected Route. */
  laps: number
  onLaps: (laps: number) => void
}

export function RoutesPanel({ routes, bests, riderKg, onWeight, selectedId, onSelect, laps, onLaps }: Props) {
  const selected = routes.find((route) => route.id === selectedId)
  const most = selected ? maxLaps(selected) : 1
  return (
    <Panel>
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
      <View accessibilityRole="radiogroup" accessibilityLabel="Routes" style={{ gap: space.sm }}>
        {routes.map((route) => {
          const chosen = route.id === selectedId
          const count = chosen ? laps : 1
          const best = bests[routeBestKey(route.id, count)]
          return (
            <Pressable key={route.id} accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={() => onSelect(route.id)}
              style={{ gap: space.xs, backgroundColor: color.raised, borderRadius: radius.control, padding: space.md, borderWidth: 2, borderColor: chosen ? color.primary : color.raised }}>
              <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>{chosen ? '✓ ' : ''}{route.name}</Text>
              {route.id === 'route-hairpin-hill' && <P dim style={{ fontSize: 13 }}>Synthetic demo</P>}
              <P dim>{formatKm(route.lengthMeters * count)} · {Math.round(route.climbMeters * count)} m climb{route.traps.length > 0 ? ` · ${route.traps.length} Speed Trap${route.traps.length > 1 ? 's' : ''}${route.loop ? ' a lap' : ''}` : ''}</P>
              <Text style={{ color: best === undefined ? color.secondary : color.warning, fontSize: 14, fontWeight: '700' }}>{best === undefined ? 'No time yet' : `Best ${formatTime(best)}`}{count > 1 ? ` · ${formatLaps(count)}` : ''}</Text>
            </Pressable>
          )
        })}
      </View>
      {selected && most > 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
          <P style={{ fontWeight: '700' }}>Laps</P>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Step label="One lap fewer" glyph="−" disabled={laps <= 1} onPress={() => onLaps(laps - 1)} />
            <Text style={{ color: color.text, fontSize: 20, fontWeight: '800', minWidth: 72, textAlign: 'center' }}>{formatLaps(laps)}</Text>
            <Step label="One lap more" glyph="+" disabled={laps >= most} onPress={() => onLaps(laps + 1)} />
          </View>
        </View>
      )}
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
