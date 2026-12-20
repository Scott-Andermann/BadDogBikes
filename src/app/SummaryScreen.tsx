import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import type { RideRecording } from '../core/ride-fit'
import { color, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { streakMultiplier } from '../progression/rep'
import { exportRideFit } from './exportRideFit'
import type { RideReport, RideResult } from './profile'
import { RankUp, RepPanel, TestDuePanel } from './repPanels'
import { Button, GradeBadge, H, IconRow, P, Panel } from './ui'

const note = { color: color.secondary, fontSize: 13 } as const

type Props = { ride: RideResult; report: RideReport; testDue: boolean; onRampTest: () => void; onKennel: () => void; onHome: () => void }

export function SummaryScreen({ ride, report, testDue, onRampTest, onKennel, onHome }: Props) {
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const exportFit = async (recording: RideRecording) => {
    setExporting(true)
    setExportError(null)
    const outcome = await exportRideFit(recording)
    setExportError(outcome === 'shared' ? null : outcome)
    setExporting(false)
  }
  const passes = ride.records.filter((r) => r.passed).length

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <H size="title">{ride.forfeited ? 'Ride forfeited' : report.bossWon ? 'Boss beaten!' : 'Ride complete'}</H>
      <P dim>{ride.minutesRidden} min ridden · {passes}/{ride.records.length} Passes{ride.forfeited ? ' · earned Rewards kept, no Depth' : ''}</P>

      <RankUp report={report} onKennel={onKennel} />

      {report.newOffers.some((o) => o.bonus) && (
        <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
          <H>Depth {report.depthAfter} reached</H>
          <P>You earned a bonus prize: pick new gear in the Garage.</P>
          <Button label="Choose now" onPress={onKennel} />
        </Panel>
      )}
      {testDue && <TestDuePanel onRampTest={onRampTest} />}

      <Panel>
        <H size="sub">Challenges</H>
        {ride.records.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm }}>
              <P>{i + 1}.</P>
              {r.isBoss && <IconRow source={icons.boss}><P>Boss ·</P></IconRow>}
              <P>{r.passed ? 'Pass' : 'Missed'}{r.raceWon ? ' · race won' : ''}</P>
              {r.shieldUsed && <IconRow source={upgradeArt['streak-keeper']}><Text style={note}>shielded</Text></IconRow>}
              {r.bumped && <IconRow source={icons.nose}><Text style={note}>+1 Grade</Text></IconRow>}
              <Text style={note}>×{streakMultiplier(r.streak, r.streakCap).toFixed(1)}</Text>
            </View>
            <GradeBadge grade={r.grade} />
          </View>
        ))}
        {ride.records.length === 0 && <P dim>No Challenges finished.</P>}
      </Panel>

      <RepPanel report={report} depth={report.depthBefore} />

      <View style={{ flexDirection: 'row', gap: space.lg }}>
        <Panel style={{ flex: 1 }}>
          <P dim>Chain</P>
          <IconRow source={icons.chain} size={28}><H>{report.chainAfter}</H></IconRow>
        </Panel>
        <Panel style={{ flex: 1 }}>
          <P dim>Depth</P>
          <H>{report.depthAfter}{report.depthAfter > report.depthBefore ? ' ⬆\uFE0E' : ''}</H>
        </Panel>
      </View>

      {ride.recording && (
        <View style={{ gap: space.sm }}>
          <Button kind="secondary" label={exporting ? 'Exporting…' : 'Export FIT'} disabled={exporting} onPress={() => exportFit(ride.recording!)} />
          {exportError && <P dim>{exportError}</P>}
        </View>
      )}

      <Button label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'} kind={report.newOffers.length > 0 ? 'secondary' : 'primary'} onPress={onHome} />
    </ScrollView>
  )
}
