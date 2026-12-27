import { useMemo } from 'react'
import { Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { streakMultiplier } from '../progression/rep'
import { ExportFitButton, recordedHeartRate } from './ExportFitButton'
import { exportRideFit } from './exportRideFit'
import type { RideReport, RideResult } from './profile'
import { ChainPanel, RankUp, RepPanel, RepRow, TestDuePanel } from './repPanels'
import { ChallengeTable } from './detail/Breakdowns'
import { NewAchievements } from './AchievementPanels'
import { RideDetail, Rewards, SummaryPage } from './RideDetail'
import { challengeRows } from './rideDetailData'
import type { SavedRide } from './rideHistory'
import { Button, GradeBadge, H, IconRow, P, Panel } from './ui'

const note = { color: color.secondary, fontSize: 13 } as const

type Props = {
  ride: RideResult
  report: RideReport
  saved: SavedRide | null
  testDue?: boolean
  onRampTest?: () => void
  onKennel?: () => void
  onHome?: () => void
}

export function SummaryScreen({
  ride,
  report,
  saved,
  testDue,
  onRampTest,
  onKennel,
  onHome,
}: Props) {
  const passes = ride.records.filter((r) => r.passed).length
  const rows = useMemo(() => (saved?.chart ? challengeRows(saved.chart) : []), [saved])
  const outcomes = (
    <Panel>
      <H size="sub">Challenges</H>
      {ride.records.map((r, i) => (
        <View
          key={i}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: space.sm,
            }}
          >
            <P>{i + 1}.</P>
            {r.isBoss && (
              <IconRow source={icons.boss}>
                <P>Boss ·</P>
              </IconRow>
            )}
            <P>
              {r.passed ? 'Pass' : 'Missed'}
              {r.raceWon ? ' · race won' : ''}
            </P>
            {r.shieldUsed && (
              <IconRow source={upgradeArt['streak-keeper']}>
                <Text style={note}>shielded</Text>
              </IconRow>
            )}
            {r.bumped && (
              <IconRow source={icons.nose}>
                <Text style={note}>+1 Grade</Text>
              </IconRow>
            )}
            <Text style={note}>×{streakMultiplier(r.streak, r.streakCap).toFixed(1)}</Text>
          </View>
          <GradeBadge grade={r.grade} />
        </View>
      ))}
      {ride.records.length === 0 && <P dim>No Challenges finished.</P>}
    </Panel>
  )

  return (
    <SummaryPage
      actions={
        onHome && (
          <>
            {ride.recording && (
              <ExportFitButton
                hasHeartRate={recordedHeartRate(ride.recording)}
                onExport={() => exportRideFit(ride.recording!)}
              />
            )}
            <Button
              label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'}
              kind={report.newOffers.length > 0 ? 'secondary' : 'primary'}
              onPress={onHome}
            />
          </>
        )
      }
    >
      <H size="title">
        {ride.forfeited ? 'Ride forfeited' : report.bossWon ? 'Boss beaten!' : 'Ride complete'}
      </H>
      <P dim>
        {ride.minutesRidden} min ridden · {passes}/{ride.records.length} Passes
        {ride.forfeited ? ' · earned Rewards kept, no Depth' : ''}
      </P>

      <Rewards saved={saved}>
        <NewAchievements ids={report.achievements} />
        <RankUp report={report} onKennel={onKennel} />

        {report.newOffers.some((o) => o.bonus) && (
          <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
            <H>Depth {report.depthAfter} reached</H>
            <P>
              {onKennel
                ? 'You earned a bonus prize: pick new gear in the Garage.'
                : 'You earned a bonus prize.'}
            </P>
            {onKennel && <Button label="Choose now" onPress={onKennel} />}
          </Panel>
        )}
        {testDue && onRampTest && <TestDuePanel onRampTest={onRampTest} />}
      </Rewards>

      <RideDetail saved={saved}>
        {rows.length > 0 ? <ChallengeTable rows={rows} records={ride.records} /> : outcomes}
      </RideDetail>

      <RepRow report={report}>
        {/* The table has no Streaks or shields, which are what the Rep came from. */}
        {rows.length > 0 && outcomes}
        <RepPanel report={report} depth={report.depthBefore} />
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <ChainPanel report={report} />
          <Panel style={{ flex: 1 }}>
            <P dim>Depth</P>
            <H>
              {report.depthAfter}
              {report.depthAfter > report.depthBefore ? ' ⬆\uFE0E' : ''}
            </H>
          </Panel>
        </View>
      </RepRow>
    </SummaryPage>
  )
}
