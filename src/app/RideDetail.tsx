// What a finished Ride shows below its result, on every summary and in Ride history. The panels are in detail/.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ScrollView, Text, View } from 'react-native'
import type { RideNumbers } from '../core/ride-metrics'
import { color, space } from '../design/theme'
import { SummaryPopups } from './AchievementPopup'
import { BestLapPanel } from './detail/BestLapPanel'
import { ClimbTable } from './detail/Breakdowns'
import { ElevationSpeedPanel, GapPanel } from './detail/CoursePanels'
import { MilestonesPanel } from './detail/MilestonesPanel'
import { Small } from './detail/parts'
import { CurvePanel, PowerPanel, ZonesPanel } from './detail/PowerPanels'
import { bestCurve, climbRows, curveBest } from './rideDetailData'
import type { SavedRide } from './rideHistory'
import { formatTime } from './routeFormat'
import { P, Panel } from './ui'

/** Hands on the Ride once it is saved, and null until then or if that fails. */
export function WhenSaved({
  saved,
  children,
}: {
  saved: Promise<SavedRide>
  children: (ride: SavedRide | null) => ReactNode
}) {
  const [ride, setRide] = useState<SavedRide | null>(null)
  useEffect(() => {
    let current = true
    setRide(null)
    saved.then(
      (done) => {
        if (current) setRide(done)
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [saved])
  return children(ride)
}

/** Only a Ride that just ended has `actions`, and pop-ups. The buttons stay below the page, so panels that arrive late never push them from under a finger. */
export function SummaryPage({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const width = { width: '100%', maxWidth: 760, alignSelf: 'center' } as const
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ ...width, padding: space.lg, gap: space.lg, paddingBottom: 40 }}
      >
        {children}
      </ScrollView>
      {actions && (
        <View>
          <SummaryPopups />
        </View>
      )}
      {actions && (
        <View style={{ borderTopWidth: 1, borderTopColor: color.raised }}>
          <View
            style={{
              ...width,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
              gap: space.sm,
            }}
          >
            {actions}
          </View>
        </View>
      )}
    </View>
  )
}

const graceMs = 1000

/**
 * Milestones, then the panels that hold a button. Those wait a moment for the Milestones, which would push them down;
 * Milestones later than that go below them.
 */
export function Rewards({ saved, children }: { saved: SavedRide | null; children?: ReactNode }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (saved) return
    const timer = setTimeout(() => setLate(true), graceMs)
    return () => clearTimeout(timer)
  }, [saved])
  const milestones = saved && <MilestonesPanel milestones={saved.entry.milestones ?? []} />
  if (late)
    return (
      <>
        {children}
        {milestones}
      </>
    )
  return (
    saved && (
      <>
        {milestones}
        {children}
      </>
    )
  )
}

function KeyNumbers({ numbers }: { numbers: RideNumbers }) {
  const { ridingSeconds, averageWatts, weightedWatts, intensity, load, workKj } = numbers
  const tiles: [label: string, value: string | null, unit?: string][] = [
    ['Riding time', formatTime(ridingSeconds)],
    ['Average power', String(averageWatts), 'W'],
    ['Weighted power', weightedWatts === null ? null : String(weightedWatts), 'W'],
    ['Intensity', intensity === null ? null : String(Math.round(intensity * 100)), '% of FTP'],
    ['Load', load === null ? null : String(Math.round(load))],
    ['Work', String(Math.round(workKj)), 'kJ'],
  ]
  return (
    <Panel style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 0, rowGap: space.md }}>
      {tiles.map(
        ([label, value, unit]) =>
          value !== null && (
            <View key={label} style={{ flexBasis: '33%', flexGrow: 1, minWidth: 136 }}>
              <Small>{label}</Small>
              <Text
                style={{ color: color.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }}
              >
                {value}
                {unit && (
                  <Text
                    style={{
                      color: color.secondary,
                      fontSize: 14,
                      fontWeight: '600',
                      letterSpacing: 0,
                    }}
                  >
                    {' '}
                    {unit}
                  </Text>
                )}
              </Text>
            </View>
          ),
      )}
    </Panel>
  )
}

/** `children` is the Ride's breakdown, which shows with or without the rest. `lap` stands in for a lap comparison. */
export function RideDetail({
  saved,
  lap,
  children,
}: {
  saved: SavedRide | null
  lap?: ReactNode
  children?: ReactNode
}) {
  const entry = saved?.entry
  const data = saved?.chart ?? null
  const climbs = useMemo(() => (saved ? climbRows(saved.entry, saved.past ?? []) : []), [saved])
  const best = useMemo(
    () => (saved ? bestCurve(saved.past ?? [], saved.entry.finishedAtMs) : {}),
    [saved],
  )
  const newBest = useMemo(() => (saved ? curveBest(saved.entry, saved.past ?? []) : null), [saved])
  return (
    <>
      <BestLapPanel saved={saved} instead={lap} />
      {entry?.numbers && <KeyNumbers numbers={entry.numbers} />}
      {entry?.numbers && !data && <P dim>The charts for this Ride aren't on this device.</P>}
      {data && entry?.kind === 'race' && <GapPanel data={data} entry={entry} />}
      {data && entry?.kind === 'route' && <ElevationSpeedPanel data={data} entry={entry} />}
      {data && (
        <PowerPanel
          data={data}
          plan={entry?.kind === 'training' ? 'Plan' : entry?.kind === 'ramp' ? 'Step' : undefined}
          warmup={entry?.kind === 'race' && (entry.summary?.race.warmupSeconds ?? 0) > 0}
        />
      )}
      {children}
      {climbs.length > 0 && <ClimbTable climbs={climbs} compared={saved?.past != null} />}
      {data && entry?.numbers && <ZonesPanel zoneSeconds={entry.numbers.zoneSeconds} />}
      {data && entry?.peaks && <CurvePanel peaks={entry.peaks} best={best} newBest={newBest} />}
    </>
  )
}
