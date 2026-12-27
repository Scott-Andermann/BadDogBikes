import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { maxLaps, travelScale, type RouteLayout } from '../race/routes'
import { loadGhost } from './ghostStore'
import { routeBestKey } from './profile'
import { formatKm, formatLaps, formatTime } from './routeFormat'
import { P, Panel, Step, Toggle } from './ui'

type Props = {
  routes: RouteLayout[]
  /** Best finish time in seconds, by `routeBestKey`. */
  bests: Record<string, number>
  selectedId: string | null
  onSelect: (routeId: string) => void
  /** Laps of the selected Route. */
  laps: number
  onLaps: (laps: number) => void
  /** Only a loop offers it. */
  timeTrial: boolean
  onTimeTrial: (on: boolean) => void
}

export function RoutesPanel({
  routes,
  bests,
  selectedId,
  onSelect,
  laps,
  onLaps,
  timeTrial,
  onTimeTrial,
}: Props) {
  const selected = routes.find((route) => route.id === selectedId)
  const most = selected ? maxLaps(selected) : 1
  return (
    <Panel>
      {routes.length === 0 && (
        <P dim>No Routes yet. They appear here once a GPX file is imported.</P>
      )}
      <View accessibilityRole="radiogroup" accessibilityLabel="Routes" style={{ gap: space.sm }}>
        {routes.map((route) => {
          const chosen = route.id === selectedId
          const count = chosen ? laps : 1
          const best = bests[routeBestKey(route.id, count)]
          return (
            <Pressable
              key={route.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              onPress={() => onSelect(route.id)}
              style={{
                gap: space.xs,
                backgroundColor: color.raised,
                borderRadius: radius.control,
                padding: space.md,
                borderWidth: 2,
                borderColor: chosen ? color.primary : color.raised,
              }}
            >
              <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>
                {chosen ? '✓ ' : ''}
                {route.name}
              </Text>
              {route.id === 'route-hairpin-hill' && (
                <P dim style={{ fontSize: 13 }}>
                  Synthetic demo
                </P>
              )}
              {travelScale(route) > 1 && (
                <P style={{ fontSize: 13, color: color.warning }}>
                  The road goes by {travelScale(route)}× as fast as you ride it
                </P>
              )}
              <P dim>
                {formatKm(route.lengthMeters * count)} · {Math.round(route.climbMeters * count)} m
                climb
                {route.traps.length > 0
                  ? ` · ${route.traps.length} Speed Trap${route.traps.length > 1 ? 's' : ''}${route.loop ? ' a lap' : ''}`
                  : ''}
              </P>
              <Text
                style={{
                  color: best === undefined ? color.secondary : color.warning,
                  fontSize: 14,
                  fontWeight: '700',
                }}
              >
                {best === undefined ? 'No time yet' : `Best ${formatTime(best)}`}
                {count > 1 ? ` · ${formatLaps(count)}` : ''}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {selected?.loop && (
        <>
          <Toggle
            label="Time Trial"
            note="Race your best lap. Starts 200 m before the line."
            on={timeTrial}
            onPress={() => onTimeTrial(!timeTrial)}
          />
          {timeTrial && <TimeTrialRecords route={selected} />}
        </>
      )}
      {selected && most > 1 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.sm,
          }}
        >
          <P style={{ fontWeight: '700' }}>Laps</P>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Step
              label="One lap fewer"
              glyph="−"
              disabled={laps <= 1}
              onPress={() => onLaps(laps - 1)}
            />
            <Text
              style={{
                color: color.text,
                fontSize: 20,
                fontWeight: '800',
                minWidth: 72,
                textAlign: 'center',
              }}
            >
              {formatLaps(laps)}
            </Text>
            <Step
              label="One lap more"
              glyph="+"
              disabled={laps >= most}
              onPress={() => onLaps(laps + 1)}
            />
          </View>
        </View>
      )}
    </Panel>
  )
}

/** The best lap and attempts, apart for a trainer and the on-screen pads. */
function TimeTrialRecords({ route }: { route: RouteLayout }) {
  const [lines, setLines] = useState<string[] | null>(null)
  useEffect(() => {
    let current = true
    setLines(null)
    void Promise.all(
      (['trainer', 'pads'] as const).map(async (source) => {
        const { best, attempts } = await loadGhost(route, source)
        if (!best && attempts === 0) return null
        return `${source === 'trainer' ? 'Trainer' : 'Pads'}: ${best ? `best lap ${formatTime(best.seconds)}` : 'no full lap yet'} · ${attempts} attempt${attempts === 1 ? '' : 's'}`
      }),
    ).then((found) => {
      if (current) setLines(found.filter((line) => line !== null))
    })
    return () => {
      current = false
    }
  }, [route])
  if (lines === null) return null
  return (
    <>
      {(lines.length > 0 ? lines : ['No ghost yet. Your first full lap makes one.']).map((line) => (
        <P key={line} dim>
          {line}
        </P>
      ))}
    </>
  )
}
