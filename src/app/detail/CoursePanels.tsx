// The charts of a Race and a Route Ride: the gap to the leader, and elevation with speed.
import { useMemo } from 'react'
import { View } from 'react-native'
import { chart, color, space } from '../../design/theme'
import { LineChart, type Mark } from '../charts/LineChart'
import { nearest, ticks, type Point } from '../charts/geometry'
import type { RideChart } from '../rideChart'
import { finishGap, riderAttacks } from '../rideDetailData'
import type { RideEntry } from '../rideHistory'
import { formatKm, formatTime } from '../routeFormat'
import { H, Panel } from '../ui'
import { Key, Small, type KeyItem } from './parts'

type Race = Extract<RideEntry, { kind: 'race' }>
type Route = Extract<RideEntry, { kind: 'route' }>

const mostLapLabels = 6
const mostNamedAttacks = 3
const looks = {
  attack: { label: 'Your Attack', tint: chart.rider, shape: 'dot' },
  rivalAttack: { label: "A rival's Attack", tint: chart.compare, shape: 'dot' },
  card: { label: 'Card played', tint: color.warning, shape: 'dot' },
  spill: { label: 'Spill', tint: color.text, shape: 'cross' },
} as const satisfies Record<string, KeyItem>

type Noted = { look: keyof typeof looks; t: number; words: string }

/** The leader is the top line, so a falling line is time lost. */
export function GapPanel({ data, entry }: { data: RideChart; entry: Race }) {
  const drawn = useMemo(() => {
    const placed = data.rows.filter(
      (row) => row.rideSeconds !== undefined && row.gapSeconds !== undefined,
    )
    // 0 as 0, not -0.
    const points: Point[] = placed.map(({ rideSeconds, gapSeconds }) => ({
      x: rideSeconds!,
      y: 0 - Math.max(0, gapSeconds!),
    }))
    const noted: Noted[] = [
      ...(entry.riderFtp === undefined
        ? []
        : riderAttacks(data, entry.riderFtp).map(({ t }) => ({
            look: 'attack' as const,
            t,
            words: 'Your Attack',
          }))),
      ...data.moments.flatMap(({ kind, t, label }): Noted[] =>
        kind === 'rivalAttack'
          ? [{ look: kind, t, words: label ? `${label} attacks` : 'A rival attacks' }]
          : kind === 'card'
            ? [{ look: kind, t, words: label ?? 'Card' }]
            : kind === 'spill'
              ? [{ look: kind, t, words: 'Spill' }]
              : [],
      ),
    ]
    const events = noted.flatMap(({ look, t, words }) => {
      // A moment is a second or so off the nearest row.
      const row = data.rows.slice(t).find((r) => r.gapSeconds !== undefined) ?? placed.at(-1)
      return row ? [{ look, words, x: row.rideSeconds!, y: 0 - Math.max(0, row.gapSeconds!) }] : []
    })
    const named = events.filter(({ look }) => look === 'attack').length <= mostNamedAttacks
    const last = points.at(-1)
    const behind = finishGap(entry) ?? -(last?.y ?? 0)
    const marks: Mark[] = [
      ...events.map(({ look, x, y }) => ({
        x,
        y,
        tint: looks[look].tint,
        cross: looks[look].shape === 'cross',
        label: look === 'attack' && named ? 'Your Attack' : '',
      })),
      ...(last && entry.finished
        ? [
            {
              x: last.x,
              y: last.y!,
              label: entry.place === 1 ? 'First' : `+${behind.toFixed(1)} s`,
            },
          ]
        : []),
    ]
    const most = points.reduce((sum, { y }) => Math.max(sum, -y!), 0)
    const lapTimes = entry.summary?.race.lapTimes ?? []
    const every = Math.ceil(lapTimes.length / mostLapLabels)
    let from = 0
    const xLabels = lapTimes.flatMap((seconds, i) => {
      const x = from + seconds / 2
      from += seconds
      return i % every === 0 ? [{ x, label: `Lap ${i + 1}` }] : []
    })
    const near = (last?.x ?? 0) / 40
    return {
      points,
      series: [{ points, tint: chart.rider }],
      yTicks: ticks(0, Math.max(1, most), 4).map((y) => 0 - y),
      marks,
      ...(lapTimes.length > 1 ? { xLabels } : { formatX: formatTime }),
      key: Object.entries(looks).flatMap(([look, item]) =>
        events.some((e) => e.look === look) ? [item] : [],
      ),
      readout: (x: number) => {
        const gap = -(nearest(points, x)?.y ?? 0)
        const here = events
          .filter((e) => Math.abs(e.x - x) <= near)
          .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
        return [formatTime(x), gap === 0 ? 'in the lead' : `${gap.toFixed(1)} s back`, here?.words]
          .filter(Boolean)
          .join(' · ')
      },
    }
  }, [data, entry])
  const { points, key, ...lines } = drawn
  if (!points.length) return null
  return (
    <Panel style={{ gap: space.sm }}>
      <H size="sub">Gap to the leader</H>
      <LineChart
        height={136}
        {...lines}
        formatY={(y) => `${-y || 0} s`}
        label="Gap to the leader through the Race"
      />
      {key.length > 0 && <Key items={key} />}
    </Panel>
  )
}

const km = (meters: number) => (meters === 0 ? '0 km' : formatKm(meters))
/** Labels of one length, so the two charts start at the same place and a hill sits over its speed. */
const even = (y: number) => String(y).padStart(3)

export function ElevationSpeedPanel({ data, entry }: { data: RideChart; entry: Route }) {
  const drawn = useMemo(() => {
    const placed = data.rows.filter((row) => row.courseMeters !== undefined)
    // A Time Trial's run-up starts part way round.
    const start = placed[0]?.courseMeters ?? 0
    const height = placed.map((row) => ({
      x: row.courseMeters! - start,
      y: row.elevationMeters ?? null,
    }))
    const speed = placed.map((row) => ({ x: row.courseMeters! - start, y: row.speedKmh ?? null }))
    const range = (points: Point[]) =>
      points.reduce(
        ([low, high], { y }) =>
          y === null ? ([low, high] as const) : ([Math.min(low, y), Math.max(high, y)] as const),
        [Infinity, -Infinity] as const,
      )
    const [low, high] = range(height)
    const traps = (entry.summary?.end.traps ?? []).flatMap((trap) => {
      const row =
        placed.find(({ rideSeconds }) => rideSeconds !== undefined && rideSeconds >= trap.at) ??
        placed.at(-1)
      return row?.speedKmh === undefined
        ? []
        : [{ x: row.courseMeters! - start, y: row.speedKmh, cleared: trap.cleared }]
    })
    const at = (points: Point[], x: number, unit: string) => {
      const y = nearest(points, x)?.y
      return y == null ? null : `${Math.round(y)} ${unit}`
    }
    const key: KeyItem[] = [
      ...(traps.some(({ cleared }) => cleared)
        ? [{ label: 'Speed Trap cleared', tint: chart.rider, shape: 'dot' } as const]
        : []),
      ...(traps.some(({ cleared }) => !cleared)
        ? [{ label: 'Spill', shape: 'cross' } as const]
        : []),
    ]
    return {
      key,
      // Level roads get a scale of their own, or a bump would look like a mountain.
      height:
        high > -Infinity
          ? {
              series: [{ points: height, tint: chart.reference }],
              area: height,
              yTicks: ticks(Math.min(0, low), Math.max(10, high), 4),
            }
          : null,
      speed: {
        series: [{ points: speed, tint: chart.rider }],
        yTicks: ticks(0, Math.max(10, range(speed)[1]), 3),
        marks: traps.map(({ x, y, cleared }): Mark => ({ x, y, label: '', cross: !cleared })),
      },
      hasSpeed: speed.some(({ y }) => y !== null),
      readout: (x: number) =>
        [km(x), at(height, x, 'm'), at(speed, x, 'km/h')].filter(Boolean).join(' · '),
    }
  }, [data, entry])
  if (!drawn.height && !drawn.hasSpeed) return null
  return (
    <Panel>
      <H size="sub">Elevation and speed</H>
      {drawn.height && (
        <View style={{ gap: space.xs }}>
          <Small>Elevation, m</Small>
          <LineChart
            height={80}
            {...drawn.height}
            areaOnScale
            formatX={km}
            formatY={even}
            readout={drawn.readout}
            label="Elevation along the road"
          />
        </View>
      )}
      {drawn.hasSpeed && (
        <View style={{ gap: space.xs }}>
          <Small>Speed, km/h</Small>
          <LineChart
            height={80}
            {...drawn.speed}
            formatX={km}
            formatY={even}
            readout={drawn.readout}
            label="Speed along the road"
          />
          {drawn.key.length > 0 && <Key items={drawn.key} />}
        </View>
      )}
    </Panel>
  )
}
