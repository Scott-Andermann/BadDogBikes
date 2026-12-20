// What a finished Ride or Race earned, shared by both summaries.
import { Text, View } from 'react-native'
import { color } from '../design/theme'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { tuning } from '../progression/tuning'
import type { Earnings } from './profile'
import { Bar, Button, H, P, Panel } from './ui'

/** Shows only when the Rep crossed a Club Rank. */
export function RankUp({ report, onKennel }: { report: Earnings; onKennel?: () => void }) {
  const rank = rankForRep(report.repAfter)
  if (rank <= rankForRep(report.repBefore)) return null
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
      <H>{'⬆\uFE0E'} Rank {rank} · {rankName(rank)}</H>
      <P>{report.newOffers.length > 0 ? `${report.newOffers.length} new Offer${report.newOffers.length > 1 ? 's' : ''}: ${onKennel ? 'pick your new gear in the Kennel.' : 'unlocked on this Ride.'}` : 'Nothing left to unlock. Legend status!'}</P>
      {onKennel && report.newOffers.length > 0 && <Button label="Choose now" onPress={onKennel} />}
    </Panel>
  )
}

const row = (label: string, value: number, note?: string) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
    <P dim>{label}{note ? <Text style={{ fontSize: 13 }}>  {note}</Text> : null}</P>
    <P style={{ fontWeight: '700' }}>+{value.toLocaleString()}</P>
  </View>
)

export function RepPanel({ report, depth }: { report: Earnings; depth?: number }) {
  const rank = rankForRep(report.repAfter)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  return (
    <Panel>
      <H size="sub">Rep earned</H>
      {report.rep.challengeRep > 0 && row('Challenges', report.rep.challengeRep, 'Grade × Streak')}
      {report.rep.raceRep > 0 && row('Finish', report.rep.raceRep, 'place × laps')}
      {report.rep.upgradeRep > 0 && row('Bonuses', report.rep.upgradeRep)}
      {row('Riding', report.rep.ridingRep, `${tuning.repPerMinute}/min`)}
      {report.rep.bossRep > 0 && row('Boss', report.rep.bossRep, `Depth ${depth}`)}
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
  )
}
