// The tables that split a Ride into its Challenges, laps or climbs.
import { Text } from 'react-native'
import { grades } from '../../design/theme'
import type { ChallengeResult } from '../../game/ledger'
import { lapClock, ordinal } from '../../racing/raceDisplay'
import type { ClimbTime } from '../climbs'
import type { SplitRow } from '../rideDetailData'
import { formatGap, formatTime } from '../routeFormat'
import { gradeSymbol, H, Panel } from '../ui'
import { missing, Table } from './parts'

const orMissing = (value: number | null) => value ?? missing
const anyOf = (values: (number | null)[]) => values.some((value) => value !== null)

export function ChallengeTable({
  rows,
  records,
}: {
  rows: SplitRow[]
  records: readonly ChallengeResult[]
}) {
  return (
    <Panel>
      <H size="sub">Challenges</H>
      <Table
        columns={[
          {
            head: '',
            flex: 1.3,
            cells: rows.map(({ label }, i) => {
              const record = records[i]
              return `${label}${record?.isBoss ? ' · Boss' : ''}${record && !record.passed ? ' · Missed' : ''}`
            }),
          },
          { head: 'Time', cells: rows.map(({ seconds }) => formatTime(seconds)), flex: 0.9 },
          {
            head: 'Plan',
            cells: rows.map(({ planWatts }) =>
              planWatts === null ? missing : Math.round(planWatts),
            ),
            flex: 0.8,
          },
          {
            head: 'Avg W',
            cells: rows.map(({ averageWatts }) => orMissing(averageWatts)),
            flex: 0.9,
          },
          ...(anyOf(rows.map((row) => row.averageHeartRate))
            ? [
                {
                  head: 'bpm',
                  cells: rows.map(({ averageHeartRate }) => orMissing(averageHeartRate)),
                  flex: 0.6,
                },
              ]
            : []),
          {
            head: 'Grade',
            flex: 1.8,
            cells: rows.map((_, i) => {
              const grade = records[i]?.grade
              return grade ? (
                <Text key={i} style={{ color: grades[grade], fontWeight: '700' }}>
                  {gradeSymbol[grade]} {grade}
                </Text>
              ) : (
                missing
              )
            }),
          },
        ]}
      />
    </Panel>
  )
}

/** Without a recording there are only the times. */
export function LapTable({ rows }: { rows: SplitRow[] }) {
  const fastest = Math.min(...rows.map(({ seconds }) => seconds))
  return (
    <Panel>
      <H size="sub">Laps</H>
      <Table
        columns={[
          {
            head: 'Lap',
            flex: 1.4,
            cells: rows.map(
              ({ label, seconds }) =>
                `${label}${rows.length > 1 && seconds === fastest ? ' · Best lap' : ''}`,
            ),
          },
          { head: 'Time', cells: rows.map(({ seconds }) => lapClock(seconds)) },
          ...(anyOf(rows.map((row) => row.averageWatts))
            ? [{ head: 'Avg W', cells: rows.map(({ averageWatts }) => orMissing(averageWatts)) }]
            : []),
          ...(anyOf(rows.map((row) => row.place))
            ? [
                {
                  head: 'Place',
                  cells: rows.map(({ place }) => (place === null ? missing : ordinal(place))),
                },
              ]
            : []),
        ]}
      />
    </Panel>
  )
}

/** `compared` is false when the Rides before this one aren't known. */
export function ClimbTable({
  climbs,
  compared,
}: {
  compared: boolean
  climbs: (ClimbTime & { slope: number; best: number | null })[]
}) {
  return (
    <Panel>
      <H size="sub">Climbs</H>
      <Table
        columns={[
          {
            head: 'Climb',
            flex: 1.6,
            cells: climbs.map(
              ({ startMeters, endMeters, slope }) =>
                `${((endMeters - startMeters) / 1000).toFixed(1)} km at ${Math.round(slope * 100)}%`,
            ),
          },
          { head: 'Time', cells: climbs.map(({ seconds }) => formatTime(seconds)) },
          ...(anyOf(climbs.map((climb) => climb.averageWatts))
            ? [
                {
                  head: 'Avg W',
                  cells: climbs.map(({ averageWatts }) =>
                    averageWatts === null ? missing : Math.round(averageWatts),
                  ),
                },
              ]
            : []),
          ...(compared
            ? [
                {
                  head: 'vs best',
                  cells: climbs.map(({ seconds, best }) =>
                    best === null ? missing : formatGap(seconds - best),
                  ),
                },
              ]
            : []),
        ]}
      />
    </Panel>
  )
}
