import { ScrollView, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { streakMultiplier } from '../progression/rep'
import { tuning } from '../progression/tuning'
import type { RideReport, RideResult } from './profile'
import { Bar, Button, GradeBadge, H, P, Panel } from './ui'

type Props = { ride: RideResult; report: RideReport; onKennel: () => void; onHome: () => void }

export function SummaryScreen({ ride, report, onKennel, onHome }: Props) {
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
          <H>⬆ Rank {rank} · {rankName(rank)}</H>
          <P>{report.newOffers.length > 0 ? `${report.newOffers.length} new Offer${report.newOffers.length > 1 ? 's' : ''}: pick your new gear in the Kennel.` : 'Nothing left to unlock. Legend status!'}</P>
          {report.newOffers.length > 0 && <Button label="Choose now" onPress={onKennel} />}
        </Panel>
      )}

      <Panel>
        <H size="sub">Challenges</H>
        {ride.records.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <P>
              {i + 1}. {r.isBoss ? '👑 Boss · ' : ''}{r.passed ? 'Pass' : 'Missed'}{r.raceWon ? ' · race won' : ''}
              <Text style={{ color: color.secondary, fontSize: 13 }}>
                {r.shieldUsed ? '  🛡 shielded' : ''}{r.bumped ? '  👃 +1 Grade' : ''}  ×{streakMultiplier(r.streak).toFixed(1)}
              </Text>
            </P>
            <GradeBadge grade={r.grade} />
          </View>
        ))}
        {ride.records.length === 0 && <P dim>No Challenges finished.</P>}
      </Panel>

      <Panel>
        <H size="sub">Rep earned</H>
        {row('Challenges', report.rep.challengeRep, 'Grade × Streak')}
        {report.rep.upgradeRep > 0 && row('Upgrades', report.rep.upgradeRep)}
        {row('Riding', report.rep.ridingRep, `${tuning.repPerMinute}/min`)}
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
          <H>🔗 {report.chainAfter}</H>
        </Panel>
        <Panel style={{ flex: 1 }}>
          <P dim>Depth</P>
          <H>{report.depthAfter}{report.depthAfter > report.depthBefore ? ' ⬆' : ''}</H>
        </Panel>
      </View>

      <Button label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'} kind={report.newOffers.length > 0 ? 'secondary' : 'primary'} onPress={onHome} />
    </ScrollView>
  )
}
