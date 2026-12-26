import { ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space } from '../design/theme'
import type { RouteLayout } from '../race/routes'
import { lapClock } from '../racing/raceDisplay'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { tuning } from '../progression/tuning'
import type { RouteReport } from './profile'
import type { RouteRideEnd } from './RouteRideScreen'
import { exportRideFit } from './exportRideFit'
import { ExportFitButton, recordedHeartRate } from './ExportFitButton'
import { bestLine, formatKm, formatLaps, formatTime, trapLine } from './routeFormat'
import { Bar, Button, H, IconRow, P, Panel } from './ui'

type Props = { layout: Pick<RouteLayout, 'name' | 'traps'>; end: RouteRideEnd; report: RouteReport; onKennel?: () => void; onHome?: () => void }

export function RouteSummaryScreen({ layout, end, report, onKennel, onHome }: Props) {
  const { result, traps, ridingSeconds } = end
  const trial = result.timeTrial
  const finished = trial ? trial.finished : result.finishSeconds !== null
  const rankBefore = rankForRep(report.repBefore)
  const rank = rankForRep(report.repAfter)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  // Only Rides saved before Spills have penalties; their finish time includes them.
  const penalty = traps.reduce((sum, t) => sum + (t.penaltySeconds ?? 0), 0)
  const best = bestLine(result.finishSeconds, report.previousBest, report.isBest)
  const row = (label: string, value: number, note?: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <P dim>{label}{note ? <Text style={{ fontSize: 13 }}>  {note}</Text> : null}</P>
      <P style={{ fontWeight: '700' }}>+{value.toLocaleString()}</P>
    </View>
  )

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <H size="title">{finished ? (trial ? 'Time Trial finished' : report.isBest ? 'New best!' : 'Route finished') : 'Ride forfeited'}</H>
      <P dim>{layout.name}{result.laps > 1 ? ` · ${formatLaps(result.laps)}` : ''} · {formatKm(result.lengthMeters)} · {Math.round(result.climbMeters)} m climb{finished ? '' : trial ? ' · Rep for the riding kept' : ' · no finish time, Rep for the riding kept'}</P>

      {rank > rankBefore && (
        <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
          <H>{'⬆\uFE0E'} Rank {rank} · {rankName(rank)}</H>
          <P>{report.newOffers.length > 0 ? `${report.newOffers.length} new Offer${report.newOffers.length > 1 ? 's' : ''}: ${onKennel ? 'pick your new gear in the Garage.' : 'unlocked on this Ride.'}` : 'Nothing left to unlock. Legend status!'}</P>
          {onKennel && report.newOffers.length > 0 && <Button label="Choose now" onPress={onKennel} />}
        </Panel>
      )}

      {trial && (
        <Panel>
          <P dim>Best lap</P>
          <Text style={{ color: color.text, fontSize: 48, fontWeight: '800', letterSpacing: -1 }}>{trial.bestLapSeconds === null ? 'None yet' : lapClock(trial.bestLapSeconds)}</Text>
          <P dim>{trial.attempts} attempt{trial.attempts === 1 ? '' : 's'} on this Route</P>
        </Panel>
      )}

      {finished && (
        <Panel>
          {!trial && <P dim>Finish time</P>}
          {!trial && <Text style={{ color: color.text, fontSize: 48, fontWeight: '800', letterSpacing: -1 }}>{formatTime(result.finishSeconds ?? 0)}</Text>}
          {best && <P style={{ color: report.isBest ? color.warning : color.secondary, fontWeight: '700' }}>{best}</P>}
          {!trial && <View style={{ height: 1, backgroundColor: color.raised }} />}
          {ridingSeconds !== undefined && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P dim>Riding time</P><P style={{ fontWeight: '700' }}>{formatTime(ridingSeconds)}</P>
            </View>
          )}
          {layout.traps.length === 0 && <P dim>This Route has no Speed Traps.</P>}
          {layout.traps.map((trap, i) => {
            const passes = traps.filter((r) => r.index % layout.traps.length === i)
            const missed = passes.some((r) => !r.cleared)
            return (
              <View key={trap.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                <P dim style={{ flexShrink: 1 }}>Speed Trap {i + 1} · {trap.targetKmh} km/h</P>
                <P style={{ fontWeight: '700', color: passes.length === 0 ? color.secondary : missed ? color.error : color.connected }}>
                  {trapLine(passes)}
                </P>
              </View>
            )
          })}
          {penalty > 0 && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P dim>Time penalties</P><P style={{ fontWeight: '700', color: color.error }}>+{penalty.toFixed(1)} s</P>
            </View>
          )}
        </Panel>
      )}

      {end.recording && <ExportFitButton hasHeartRate={recordedHeartRate(end.recording)} onExport={() => exportRideFit(end.recording!)} />}

      {!!result.lapTimes?.length && (
        <Panel>
          <H size="sub">Your lap times</H>
          {result.lapTimes.map((seconds, index) => (
            <View key={index} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P>Lap {index + 1}{seconds === Math.min(...result.lapTimes!) ? ' · Best lap' : ''}</P>
              <P>{lapClock(seconds)}</P>
            </View>
          ))}
        </Panel>
      )}
      <Panel>
        <H size="sub">Rep earned</H>
        {row('Riding', report.rep.ridingRep, `${tuning.repPerMinute}/min`)}
        {finished && row('Route', report.rep.routeRep, `${tuning.routeRepPerKm}/km + ${tuning.routeRepPerClimbMeter}/m climbed${report.isBest && report.previousBest !== null ? ` + ${tuning.routeBestRep} new best` : ''}`)}
        {row('Chain', report.rep.chainRep, report.chainBonusEligible ? `ride ${report.chainAfter}` : report.qualifying ? 'already rode today' : `needs ${tuning.chainQualifyingMinutes}+ min`)}
        <View style={{ height: 1, backgroundColor: color.raised }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <H size="sub">Total</H>
          <H size="sub">+{report.rep.total.toLocaleString()} Rep</H>
        </View>
        <Bar value={report.repAfter - floor} max={next - floor} height={12} />
        <P dim>{report.repAfter.toLocaleString()} lifetime Rep · {(next - report.repAfter).toLocaleString()} to Rank {rank + 1}</P>
      </Panel>

      <Panel>
        <P dim>Chain</P>
        <IconRow source={icons.chain} size={28}><H>{report.chainAfter}</H></IconRow>
      </Panel>

      {onHome && <Button label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'} kind={report.newOffers.length > 0 ? 'secondary' : 'primary'} onPress={onHome} />}
    </ScrollView>
  )
}
