import { useMemo } from 'react'
import { Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { routeById, type RouteLayout } from '../race/routes'
import { lapClock } from '../racing/raceDisplay'
import { rankForRep, repForRank } from '../progression/club'
import { tuning } from '../progression/tuning'
import type { RouteReport } from './profile'
import type { RouteRideEnd } from './RouteRideScreen'
import { exportRideFit } from './exportRideFit'
import { ExportFitButton, recordedHeartRate } from './ExportFitButton'
import { bestLine, formatKm, formatLaps, formatTime, trapLine } from './routeFormat'
import { LapTable } from './detail/Breakdowns'
import { ChainPanel, RankUp, RepRow } from './repPanels'
import { NewAchievements } from './AchievementPanels'
import { RideDetail, Rewards, SummaryPage } from './RideDetail'
import { lapRows, noChart } from './rideDetailData'
import type { SavedRide } from './rideHistory'
import { Bar, Button, H, P, Panel } from './ui'

type Props = {
  layout: Pick<RouteLayout, 'name' | 'traps'>
  end: RouteRideEnd
  report: RouteReport
  saved: SavedRide | null
  onKennel?: () => void
  onHome?: () => void
}

export function RouteSummaryScreen({ layout, end, report, saved, onKennel, onHome }: Props) {
  const { result, traps, ridingSeconds } = end
  const trial = result.timeTrial
  const finished = trial ? trial.finished : result.finishSeconds !== null
  const rank = rankForRep(report.repAfter)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  // Only Rides saved before Spills have penalties; their finish time includes them.
  const penalty = traps.reduce((sum, t) => sum + (t.penaltySeconds ?? 0), 0)
  const best = bestLine(
    result.finishSeconds,
    report.previousBest,
    report.isBest,
    result.laps,
    result.laps > 1 || routeById(result.routeId)?.loop === true,
  )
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

  const laps = useMemo(
    () => lapRows(saved?.chart ?? noChart, result.lapTimes ?? [], result.runUpSeconds),
    [saved, result],
  )
  // The best lap panel has the time of a lone lap, but it is left out on the pads and when past Rides can't be read.
  const showLaps =
    trial || result.laps > 1 || result.trainerActiveSeconds === undefined || saved?.past === null
  // The key numbers have the riding time when there are any.
  const ridingTime = saved?.entry.numbers ? undefined : ridingSeconds

  return (
    <SummaryPage
      actions={
        onHome && (
          <>
            {end.recording && (
              <ExportFitButton
                hasHeartRate={recordedHeartRate(end.recording)}
                onExport={() => exportRideFit(end.recording!)}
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
        {finished
          ? trial
            ? 'Time Trial finished'
            : !report.isBest
              ? 'Route finished'
              : report.previousBest === null
                ? 'Finished!'
                : 'New best time!'
          : 'Ride forfeited'}
      </H>
      <P dim>
        {layout.name}
        {result.laps > 1 ? ` · ${formatLaps(result.laps)}` : ''} · {formatKm(result.lengthMeters)} ·{' '}
        {Math.round(result.climbMeters)} m climb
        {trial ? ` · ${trial.attempts} attempt${trial.attempts === 1 ? '' : 's'}` : ''}
        {finished
          ? ''
          : trial
            ? ' · Rep for the riding kept'
            : ' · no finish time, Rep for the riding kept'}
      </P>
      {finished && !trial && (
        <P style={{ color: report.isBest ? color.warning : color.text, fontWeight: '700' }}>
          {formatTime(result.finishSeconds ?? 0)}
          {best ? ` · ${best}` : ''}
        </P>
      )}

      <Rewards saved={saved}>
        <NewAchievements ids={report.achievements} />
        <RankUp report={report} onKennel={onKennel} />
      </Rewards>

      <RideDetail
        saved={saved}
        lap={
          trial && (
            <Panel>
              <P dim>Best lap</P>
              <Text
                style={{ color: color.text, fontSize: 48, fontWeight: '800', letterSpacing: -1 }}
              >
                {trial.bestLapSeconds === null ? 'None yet' : lapClock(trial.bestLapSeconds)}
              </Text>
            </Panel>
          )
        }
      >
        {showLaps && laps.length > 0 && <LapTable rows={laps} />}
        {finished && (ridingTime !== undefined || layout.traps.length > 0) && (
          <Panel>
            {ridingTime !== undefined && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <P dim>Riding time</P>
                <P style={{ fontWeight: '700' }}>{formatTime(ridingTime)}</P>
              </View>
            )}
            {layout.traps.map((trap, i) => {
              const passes = traps.filter((r) => r.index % layout.traps.length === i)
              const missed = passes.some((r) => !r.cleared)
              return (
                <View
                  key={trap.id}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}
                >
                  <P dim style={{ flexShrink: 1, fontSize: 14 }}>
                    Speed Trap {i + 1} · {trap.targetKmh} km/h
                  </P>
                  <P
                    style={{
                      flexShrink: 0,
                      fontSize: 14,
                      fontWeight: '700',
                      color:
                        passes.length === 0
                          ? color.secondary
                          : missed
                            ? color.error
                            : color.connected,
                    }}
                  >
                    {trapLine(passes)}
                  </P>
                </View>
              )
            })}
            {penalty > 0 && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <P dim>Time penalties</P>
                <P style={{ fontWeight: '700', color: color.error }}>+{penalty.toFixed(1)} s</P>
              </View>
            )}
          </Panel>
        )}
      </RideDetail>

      <RepRow report={report}>
        <Panel>
          <H size="sub">Rep earned</H>
          {row('Riding', report.rep.ridingRep, `${tuning.repPerMinute}/min`)}
          {finished &&
            row(
              'Route',
              report.rep.routeRep,
              `${tuning.routeRepPerKm}/km + ${tuning.routeRepPerClimbMeter}/m climbed${report.isBest && report.previousBest !== null ? ` + ${tuning.routeBestRep} new best` : ''}`,
            )}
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
        <ChainPanel report={report} />
      </RepRow>
    </SummaryPage>
  )
}
