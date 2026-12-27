// This Ride's best lap against the rider's best ever on the course.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { chart, color, space } from '../../design/theme'
import type { RaceTrackId } from '../../race/protocol'
import { lapClock } from '../../racing/raceDisplay'
import { routeElevation } from '../../route/slope'
import {
  bestLapView,
  lapOutcome,
  lapsApart,
  type BestLapView,
  type LapComparison,
  type Stretch,
} from '../bestLap'
import { LineChart } from '../charts/LineChart'
import { nearest } from '../charts/geometry'
import { shortDate } from '../milestones'
import { raceCourse } from '../raceCourse'
import { loadChart } from '../rideChart'
import type { RideEntry, SavedRide } from '../rideHistory'
import { formatGap } from '../routeFormat'
import { H, P, Panel } from '../ui'
import { missing, Small, Table } from './parts'

const kindOf = (ride: RideEntry): string =>
  ride.kind === 'race'
    ? 'Race'
    : ride.kind === 'route' && ride.summary?.end.result.timeTrial
      ? 'Time Trial'
      : 'Route Ride'

/** `instead` shows until there is a lap to compare, and for good when there is none. */
export function BestLapPanel({ saved, instead }: { saved: SavedRide | null; instead?: ReactNode }) {
  const [view, setView] = useState<BestLapView | null>(null)
  useEffect(() => {
    let current = true
    setView(null)
    if (saved)
      bestLapView(saved, loadChart).then(
        (found) => {
          if (current) setView(found)
        },
        () => {},
      )
    return () => {
      current = false
    }
  }, [saved])
  if (!saved || !view) return instead ?? null

  const { now, best, bestSolo, comparison } = view
  const { entry } = saved
  const outcome = best && lapOutcome(entry, now.seconds, best.seconds)
  const won = outcome === 'record'
  const verdict = () => {
    if (!best || !outcome) return 'First time here'
    const apart = `${lapsApart(now.seconds, best.seconds)} s`
    return {
      record: `New best, ${apart} faster`,
      uncounted: `${apart} faster than your best, but this Ride wasn't finished`,
      level: 'Level with your best ever',
      slower: `${apart} off your best ever`,
    }[outcome]
  }
  const soloVerdict = () => {
    if (!bestSolo) return ''
    const apart = `${lapsApart(now.seconds, bestSolo.seconds)} s`
    return {
      record: `you beat it by ${apart}`,
      uncounted: `you were ${apart} faster`,
      level: 'you were level with it',
      slower: `you were ${apart} off it`,
    }[lapOutcome(entry, now.seconds, bestSolo.seconds)]
  }
  // Only a Race has a Draft, so it matters when this lap was ridden alone.
  const drafted = best !== null && !best.solo && entry.kind === 'route'
  return (
    <Panel style={won ? { borderWidth: 2, borderColor: color.warning } : undefined}>
      <View>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}
        >
          <H size="sub">Best lap</H>
          <Small>{kindOf(entry)}</Small>
        </View>
        <Text style={{ color: color.text, fontSize: 32, fontWeight: '800', letterSpacing: -1 }}>
          {lapClock(now.seconds)}
        </Text>
        <P style={{ fontWeight: '700', color: won ? color.warning : color.text }}>{verdict()}</P>
        {best && (
          <Small>
            {won ? 'Old best' : 'Best'} {lapClock(best.seconds)}, in a {kindOf(best.ride)} on{' '}
            {shortDate(best.ride.finishedAtMs)}
            {drafted ? ', with a Draft' : ''}
          </Small>
        )}
        {bestSolo && (
          <Small style={{ color: color.text, marginTop: space.xs }}>
            Best solo lap {lapClock(bestSolo.seconds)}: {soloVerdict()}
          </Small>
        )}
      </View>
      {comparison && (
        <Comparison
          comparison={comparison}
          course={
            entry.kind === 'race'
              ? entry.course
              : entry.kind === 'route'
                ? (entry.routeId as RaceTrackId)
                : null
          }
          noDraft={drafted}
        />
      )}
      {best && <Averages now={now} best={best} won={won} />}
    </Panel>
  )
}

/** Round numbers of seconds for the chart to reach either way. */
const reaches = [0.5, 1, 2, 3, 5, 10, 15, 20, 30, 60]
const formatSeconds = (y: number) => (y === 0 ? '0 s' : `${y > 0 ? '+' : '−'}${Math.abs(y)} s`)

function Comparison({
  comparison: { gaps, gained, lost },
  course,
  noDraft,
}: {
  comparison: LapComparison
  course: RaceTrackId | null
  noDraft: boolean
}) {
  const drawn = useMemo(() => {
    const points = gaps.map(({ meters, seconds }) => ({ x: meters, y: seconds }))
    const most = Math.max(...gaps.map(({ seconds }) => Math.abs(seconds)))
    const reach = reaches.find((r) => r >= most) ?? Math.ceil(most / 30) * 30
    const end = gaps.at(-1)!
    const middle = end.meters / 2
    const layout = course && raceCourse(course).route
    return {
      series: [{ points, tint: chart.rider }],
      yTicks: [-reach, 0, reach],
      marks: [{ x: end.meters, y: end.seconds, label: formatGap(end.seconds) }],
      area: layout ? points.map(({ x }) => ({ x, y: routeElevation(layout, x) })) : undefined,
      formatX: (x: number) =>
        x < middle * 0.9 ? 'Start' : x > middle * 1.1 ? 'Finish' : layout ? 'Road elevation' : '',
      readout: (x: number) => `${Math.round(x)} m · ${formatGap(nearest(points, x)?.y ?? 0)}`,
      label: `Time against your best lap. ${formatGap(end.seconds)} at the finish.`,
    }
  }, [gaps, course])
  return (
    <>
      <View style={{ gap: space.xs }}>
        <Small>Time against your best, through the lap</Small>
        <View>
          <LineChart height={140} formatY={formatSeconds} {...drawn} />
          {(['Ahead', 'Behind'] as const).map((word) => (
            <Text
              key={word}
              maxFontSizeMultiplier={1}
              style={{
                position: 'absolute',
                left: 58,
                top: word === 'Ahead' ? 8 : 116,
                color: color.secondary,
                fontSize: 11,
                pointerEvents: 'none',
              }}
            >
              {word}
            </Text>
          ))}
        </View>
      </View>
      {(gained || lost) && (
        <View>
          {gained && <StretchRow stretch={gained} />}
          {lost && (
            <StretchRow
              stretch={lost}
              note={noDraft ? 'No Draft this time' : undefined}
              line={gained !== null}
            />
          )}
        </View>
      )}
    </>
  )
}

function StretchRow({
  stretch: {
    seconds,
    fromMeters,
    toMeters,
    watts: [now, best],
    road,
  },
  note,
  line,
}: {
  stretch: Stretch
  note?: string
  line?: boolean
}) {
  const won = seconds > 0
  const details = [
    `${Math.round(fromMeters)}–${Math.round(toMeters)} m`,
    now !== null && best !== null && `${Math.round(now)} W against ${Math.round(best)} W`,
    note,
  ].filter(Boolean)
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 7,
        ...(line && { borderTopWidth: 1, borderTopColor: color.raised }),
      }}
    >
      <View
        accessible={false}
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: color.secondary,
        }}
      >
        <Text
          maxFontSizeMultiplier={1}
          style={{ color: color.onPrimary, fontSize: 15, fontWeight: '800' }}
        >
          {won ? '+' : '−'}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <P style={{ fontWeight: '700' }}>
          {Math.abs(seconds).toFixed(1)} s {won ? 'gained' : 'lost'} on the {road}
        </P>
        <Small>{details.join(' · ')}</Small>
      </View>
    </View>
  )
}

function Averages({
  now,
  best,
  won,
}: {
  now: BestLapView['now']
  best: NonNullable<BestLapView['best']>
  won: boolean
}) {
  const rows = [
    { label: 'Average watts', unit: 'W', values: [now.averageWatts, best.averageWatts] },
    // The same road, so the speeds are as the times.
    {
      label: 'Average speed',
      unit: 'km/h',
      values: [now.averageKmh, (now.averageKmh * now.seconds) / best.seconds],
      decimals: 1,
    },
    { label: 'Heart rate', unit: 'bpm', values: [now.averageHeartRate, best.averageHeartRate] },
  ].filter(({ values }) => values.some((value) => value !== null))
  const cells = (i: number) =>
    rows.map(({ unit, values, decimals = 0 }) =>
      values[i] == null ? missing : `${values[i].toFixed(decimals)} ${unit}`,
    )
  return (
    <Table
      columns={[
        { head: '', cells: rows.map(({ label }) => label), flex: 1.3 },
        { head: 'This lap', cells: cells(0) },
        { head: won ? 'Old best' : 'Best ever', cells: cells(1) },
      ]}
    />
  )
}
