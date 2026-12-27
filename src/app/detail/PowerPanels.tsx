// Power and heart rate through a Ride, time in zones and the power curve.
import { useMemo } from 'react'
import { View } from 'react-native'
import { peakSeconds, type Peaks, type PeakSeconds } from '../../core/ride-metrics'
import { chart, space } from '../../design/theme'
import { BarRows } from '../charts/BarRows'
import { LineChart } from '../charts/LineChart'
import { ticks, type Point } from '../charts/geometry'
import { durations } from '../milestones'
import type { RideChart } from '../rideChart'
import { challengeSpans } from '../rideDetailData'
import { formatTime } from '../routeFormat'
import { H, Panel } from '../ui'
import { Key, Small, type KeyItem } from './parts'

const whole = (y: number) => String(y)
const greatest = (points: Point[]) => points.reduce((most, { y }) => Math.max(most, y ?? 0), 0)

/** The target as steps: two points each, so thinning can't slant them. */
function steps(rows: RideChart['rows']): Point[] {
  const out: Point[] = []
  rows.forEach(({ t, targetWatts }, i) => {
    const y = targetWatts ?? null
    if (y !== (rows[i - 1]?.targetWatts ?? null) || i === 0) out.push({ x: t, y })
    else if (y !== (rows[i + 1]?.targetWatts ?? null) || i === rows.length - 1)
      out.push({ x: t, y })
  })
  return out
}

/** `plan` names the target line, for a Ride that has one. `warmup` shades what came before the Race. */
export function PowerPanel({
  data,
  plan,
  warmup = false,
}: {
  data: RideChart
  plan?: string
  warmup?: boolean
}) {
  const { rows } = data
  const drawn = useMemo(() => {
    const watts = rows.map(({ t, watts: y }) => ({ x: t, y }))
    const pulse = rows.map(({ t, heartRateBpm: y }) => ({ x: t, y }))
    const target = steps(rows)
    const planned = plan !== undefined && target.some(({ y }) => y !== null)
    const challenges = challengeSpans(data)
    // A Race's warm-up isn't on its clock.
    const start = !warmup ? 0 : rows.findIndex((row) => row.rideSeconds !== undefined)
    const beats = pulse.flatMap(({ y }) => (y === null ? [] : [y]))
    const key: KeyItem[] = [
      ...(planned
        ? [
            { label: 'You', tint: chart.rider, shape: 'line' } as const,
            { label: plan!, tint: chart.reference, shape: 'dashes' } as const,
          ]
        : []),
      ...(challenges.length
        ? [{ label: 'Shaded: Challenges' }]
        : start > 0
          ? [{ label: 'Shaded: warm-up' }]
          : []),
    ]
    return {
      watts: {
        series: [
          ...(planned ? [{ points: target, tint: chart.reference, dashed: true }] : []),
          { points: watts, tint: chart.rider },
        ],
        yTicks: ticks(0, Math.max(100, greatest(watts), planned ? greatest(target) : 0), 4),
        bands: challenges.length ? challenges : start > 0 ? [{ from: 0, to: start }] : [],
      },
      pulse: beats.length
        ? {
            series: [{ points: pulse, tint: chart.compare }],
            yTicks: ticks(
              beats.reduce((a, b) => Math.min(a, b)),
              greatest(pulse),
              4,
            ),
          }
        : null,
      hasWatts: watts.some(({ y }) => y !== null),
      key,
      readout: (x: number) => {
        const row = rows[Math.round(x)]
        if (!row) return ''
        return [
          formatTime(row.t),
          row.watts === null ? 'no reading' : `${row.watts} W`,
          planned && row.targetWatts !== undefined && `${plan} ${Math.round(row.targetWatts)} W`,
          row.heartRateBpm !== null && `${row.heartRateBpm} bpm`,
        ]
          .filter(Boolean)
          .join(' · ')
      },
    }
  }, [data, rows, plan, warmup])
  if (!drawn.hasWatts && !drawn.pulse) return null
  const length = formatTime(rows.length)
  // The last row is the second before the end.
  const time = (x: number) => (x === rows.length - 1 ? length : formatTime(x))
  return (
    <Panel>
      {drawn.hasWatts && (
        <View style={{ gap: space.sm }}>
          <H size="sub">Power, W</H>
          <LineChart
            height={136}
            {...drawn.watts}
            formatX={time}
            formatY={whole}
            readout={drawn.readout}
            label={`Power over ${length}`}
          />
          {drawn.key.length > 0 && <Key items={drawn.key} />}
        </View>
      )}
      {drawn.pulse && (
        <View style={{ gap: space.xs }}>
          <Small>Heart rate, bpm</Small>
          <LineChart
            height={72}
            {...drawn.pulse}
            formatX={time}
            formatY={whole}
            readout={drawn.readout}
            label={`Heart rate over ${length}`}
          />
        </View>
      )}
    </Panel>
  )
}

const zoneNames = ['Recovery', 'Endurance', 'Tempo', 'Threshold', 'VO2 Max', 'Anaerobic']

export const ZonesPanel = ({ zoneSeconds }: { zoneSeconds: readonly number[] }) => (
  <Panel>
    <H size="sub">Time in zones</H>
    <BarRows
      rows={zoneNames.map((name, i) => ({ label: `${i + 1} ${name}`, value: zoneSeconds[i] ?? 0 }))}
      format={formatTime}
    />
  </Panel>
)

/** This Ride's best power at each duration, beside the rider's best before it. `newBest` is the one that gets the words. */
export function CurvePanel({
  peaks,
  best,
  newBest,
}: {
  peaks: Peaks
  best: Peaks
  newBest: PeakSeconds | null
}) {
  const { compared, lines } = useMemo(() => {
    const line = (from: Peaks) => peakSeconds.map((seconds, x) => ({ x, y: from[seconds] ?? null }))
    const mine = line(peaks)
    const before = line(best)
    const compared = before.some(({ y }) => y !== null)
    const top = newBest === null ? undefined : peaks[newBest]
    const most = Math.max(greatest(mine), greatest(before))
    return {
      compared,
      lines: {
        series: [
          ...(compared ? [{ points: before, tint: chart.compare }] : []),
          { points: mine, tint: chart.rider },
        ],
        // Room above the lines for the words.
        yTicks: ticks(0, top ? most * 1.25 : most, 4),
        marks:
          newBest !== null && top
            ? [{ x: peakSeconds.indexOf(newBest), y: top, label: `${top} W, new best` }]
            : [],
        xLabels: peakSeconds.map((seconds, x) => ({ x, label: durations[seconds] })),
        readout: (at: number) => {
          const x = Math.round(at)
          const [now, old] = [mine[x]?.y, before[x]?.y]
          return [
            durations[peakSeconds[x]!],
            now ? `${now} W` : 'Ride too short',
            old && `90-day best ${old} W`,
          ]
            .filter(Boolean)
            .join(' · ')
        },
      },
    }
  }, [peaks, best, newBest])
  if (!Object.keys(peaks).length) return null
  return (
    <Panel style={{ gap: space.sm }}>
      <View>
        <H size="sub">Power curve, W</H>
        <Small>Your best average for each length of time</Small>
      </View>
      <LineChart
        height={136}
        {...lines}
        formatY={whole}
        label="Your best average power for each length of time"
      />
      <Key
        items={[
          { label: 'This Ride', tint: chart.rider, shape: 'line' },
          ...(compared
            ? [{ label: 'Your best, last 90 days', tint: chart.compare, shape: 'line' } as const]
            : []),
        ]}
      />
    </Panel>
  )
}
