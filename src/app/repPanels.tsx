// What a finished Ride or Race earned, shared by both summaries.
import { useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space, touch } from '../design/theme'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { tuning } from '../progression/tuning'
import type { Earnings } from './profile'
import { Bar, Button, H, IconRow, P, Panel } from './ui'

/** Shows only when the Rep crossed a Club Rank. `fresh` points to the Garage from a summary with no button to it. */
export function RankUp({
  report,
  onKennel,
  fresh = onKennel !== undefined,
}: {
  report: Earnings
  onKennel?: () => void
  fresh?: boolean
}) {
  const rank = rankForRep(report.repAfter)
  const offers = report.newOffers.filter((o) => !o.bonus).length
  if (rank <= rankForRep(report.repBefore)) return null
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
      <H>
        {'⬆\uFE0E'} Rank {rank} · {rankName(rank)}
      </H>
      <P>
        {offers > 0
          ? `${offers} new Offer${offers > 1 ? 's' : ''}: ${fresh ? 'pick your new gear in the Garage.' : 'unlocked on this Ride.'}`
          : 'Nothing left to unlock. Legend status!'}
      </P>
      {onKennel && offers > 0 && <Button label="Choose now" onPress={onKennel} />}
    </Panel>
  )
}

const row = (label: string, value: number, note?: string) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
    <P dim>
      {label}
      {note ? (
        <Text style={{ fontSize: 13 }}>
          {'  '}
          {note}
        </Text>
      ) : null}
    </P>
    <P style={{ fontWeight: '700' }}>+{value.toLocaleString()}</P>
  </View>
)

/** Rep, Rank and Chain in one row. `children` is the full breakdown it opens. */
export function RepRow({ report, children }: { report: Earnings; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Panel style={{ paddingVertical: space.xs }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityHint="Shows what earned it"
          onPress={() => setOpen(!open)}
          style={({ pressed }) => ({
            minHeight: touch.minimum,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            alignContent: 'center',
            justifyContent: 'space-between',
            columnGap: space.md,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <H size="sub">+{report.rep.total.toLocaleString()} Rep</H>
          <P dim>
            Rank {rankForRep(report.repAfter)} · Chain {report.chainAfter} {open ? '⌃' : '›'}
          </P>
        </Pressable>
      </Panel>
      {open && children}
    </>
  )
}

export const ChainPanel = ({ report }: { report: Earnings }) => (
  <Panel style={{ flex: 1 }}>
    <P dim>Chain</P>
    <IconRow source={icons.chain} size={28}>
      <H>{report.chainAfter}</H>
    </IconRow>
  </Panel>
)

export function RepPanel({ report, depth }: { report: Earnings; depth?: number }) {
  const rank = rankForRep(report.repAfter)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  return (
    <Panel>
      <H size="sub">Rep earned</H>
      {report.rep.challengeRep > 0 && row('Challenges', report.rep.challengeRep, 'Grade × Streak')}
      {report.rep.raceRep > 0 && row('Finish', report.rep.raceRep, 'place × race time')}
      {report.rep.upgradeRep > 0 && row('Bonuses', report.rep.upgradeRep)}
      {row('Riding', report.rep.ridingRep, `${tuning.repPerMinute}/min`)}
      {report.rep.bossRep > 0 && row('Boss', report.rep.bossRep, `Depth ${depth}`)}
      {row(
        'Chain',
        report.rep.chainRep,
        report.chainBonusEligible
          ? `ride ${report.chainAfter}`
          : report.qualifying
            ? 'already rode today'
            : `needs ${tuning.chainQualifyingMinutes}+ min`,
      )}
      {!!report.rep.achievementRep && row('Achievements', report.rep.achievementRep)}
      <View style={{ height: 1, backgroundColor: color.raised }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <H size="sub">Total</H>
        <H size="sub">+{report.rep.total.toLocaleString()} Rep</H>
      </View>
      <Bar value={report.repAfter - floor} max={next - floor} height={12} />
      <P dim>
        {report.repAfter.toLocaleString()} lifetime Rep ·{' '}
        {(next - report.repAfter).toLocaleString()} to Rank {rank + 1}
      </P>
    </Panel>
  )
}

/** Shows while every Region is at the goal Depth. */
export function TestDuePanel({ onRampTest }: { onRampTest: () => void }) {
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
      <H>Time for a fresh FTP test</H>
      <P>
        Every Region is at Depth {tuning.depthGoal} or deeper. Finish a Ramp Test for a bonus prize.
        Every Depth then starts again at 1.
      </P>
      <Button label="Start Ramp Test" onPress={onRampTest} />
    </Panel>
  )
}
