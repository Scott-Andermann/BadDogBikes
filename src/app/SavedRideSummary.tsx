import { ScrollView } from 'react-native'
import { space } from '../design/theme'
import { clock } from '../racing/raceDisplay'
import { RampSummaryScreen } from './RampSummaryScreen'
import { RaceSummaryScreen } from './RaceSummaryScreen'
import type { RideEntry } from './rideHistory'
import { describeRide, formatMinutes } from './rideHistoryRow'
import { RouteSummaryScreen } from './RouteSummaryScreen'
import { SummaryScreen } from './SummaryScreen'
import { H, P, Panel } from './ui'

export function SavedRideSummary({ entry }: { entry: RideEntry }) {
  if (entry.summary) {
    switch (entry.kind) {
      case 'training': return <SummaryScreen {...entry.summary} />
      case 'race': return <RaceSummaryScreen {...entry.summary} />
      case 'route': return <RouteSummaryScreen {...entry.summary} />
      case 'ramp': return <RampSummaryScreen {...entry.summary} />
    }
  }

  const { outcome } = describeRide(entry)
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
      <Panel>
        <H>{outcome}</H>
        <P>{entry.kind === 'race' ? clock(entry.seconds) : formatMinutes(entry.minutesRidden)} ridden</P>
        {entry.kind === 'training' && entry.forfeited && <P>{entry.passes}/{entry.challenges} Passes</P>}
        <P>+{entry.rep.toLocaleString()} Rep</P>
      </Panel>
      <P dim>This Ride was saved before full summaries were available.</P>
    </ScrollView>
  )
}
