import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { streakMultiplier } from '../progression/rep'
import { tuning } from '../progression/tuning'
import { exportRideFit } from './exportRideFit'
import type { RideReport, RideResult } from './profile'
import { Bar, Button, GradeBadge, H, IconRow, P, Panel } from './ui'

const note = { color: color.secondary, fontSize: 13 } as const

type Props = { ride: RideResult; report: RideReport; onKennel: () => void; onHome: () => void }

export function SummaryScreen({ ride, report, onKennel, onHome }: Props) {
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const { startedAtMs, samples } = ride
  const exportFit = async () => {
    setExporting(true)
    setExportError(null)
    const outcome = await exportRideFit({ startedAtMs: startedAtMs!, samples: samples! })
    setExportError(outcome === 'shared' ? null : outcome)
    setExporting(false)
  }
  const rankBefore = rankForRep(report.repBefore)
  const rank = rankForRep(report.repAfter)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  const passes = ride.records.filter((r) => r.passed).length
  const row = (label: string, value: number, note?: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <P dim>{label}{note ? <Text style={{ fontSize: 13 }}>  {note}</Text> : null}</P>
      <P style={{ fontWeight: '700' }}>+{value.toLocaleString()}</P>
    </View>
  )

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <H size="title">{ride.forfeited ? 'Ride forfeited' : report.bossWon ? 'Boss beaten!' : 'Ride complete'}</H>
      <P dim>{ride.minutesRidden} min ridden · {passes}/{ride.records.length} Passes{ride.forfeited ? ' · earned Rewards kept, no Depth' : ''}</P>

      {rank > rankBefore && (
        <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
          <H>{'⬆\uFE0E'} Rank {rank} · {rankName(rank)}</H>
          <P>{report.newOffers.length > 0 ? `${report.newOffers.length} new Offer${report.newOffers.length > 1 ? 's' : ''}: pick your new gear in the Kennel.` : 'Nothing left to unlock. Legend status!'}</P>
          {report.newOffers.length > 0 && <Button label="Choose now" onPress={onKennel} />}
        </Panel>
      )}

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

      <Panel>
        <H size="sub">Rep earned</H>
        {row('Challenges', report.rep.challengeRep, 'Grade × Streak')}
        {report.rep.upgradeRep > 0 && row('Bonuses', report.rep.upgradeRep)}
        {row('Riding', report.rep.ridingRep, `${ride.minutesRidden} min`)}
        {report.rep.bossRep > 0 && row('Boss', report.rep.bossRep, `Depth ${report.depthBefore}`)}
        {row('Chain', report.rep.chainRep, report.chainBonusEligible ? `day ${report.chainAfter}` : report.qualifying ? 'already rode today' : `needs ${tuning.chainQualifyingMinutes}+ min`)}
        {report.rep.hustleRep > 0 && row('Hustle', report.rep.hustleRep)}
        <View style={{ height: 1, backgroundColor: color.raised }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <H size="sub">Total</H>
          <H size="sub">+{report.rep.total.toLocaleString()} Rep</H>
        </View>
        <Bar value={report.repAfter - floor} max={next - floor} height={12} />
        <P dim>{report.repAfter.toLocaleString()} lifetime Rep · {(next - report.repAfter).toLocaleString()} to Rank {rank + 1}</P>
      </Panel>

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

      {startedAtMs !== undefined && samples && (
        <View style={{ gap: space.sm }}>
          <Button kind="secondary" label={exporting ? 'Exporting…' : 'Export FIT'} disabled={exporting} onPress={exportFit} />
          {exportError && <P dim>{exportError}</P>}
        </View>
      )}

      <Button label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'} kind={report.newOffers.length > 0 ? 'secondary' : 'primary'} onPress={onHome} />
    </ScrollView>
  )
}
