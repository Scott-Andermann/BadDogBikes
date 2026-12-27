import { useMemo } from 'react'
import { View } from 'react-native'
import { color, space } from '../design/theme'
import { clock, ordinal } from '../racing/raceDisplay'
import { ExportFitButton, recordedHeartRate } from './ExportFitButton'
import { exportRideFit } from './exportRideFit'
import type { RaceResult, Earnings } from './profile'
import { raceCourse } from './raceCourse'
import { ChainPanel, RankUp, RepPanel, RepRow } from './repPanels'
import { LapTable } from './detail/Breakdowns'
import { NewAchievements } from './AchievementPanels'
import { RideDetail, Rewards, SummaryPage } from './RideDetail'
import { lapRows, noChart } from './rideDetailData'
import type { SavedRide } from './rideHistory'
import { Button, H, P, Panel } from './ui'

type Props = {
  race: RaceResult
  report: Earnings
  saved: SavedRide | null
  onKennel?: () => void
  onHome?: () => void
  onAgain?: () => void
  courseName?: string
}

export function RaceSummaryScreen({
  race,
  report,
  saved,
  onKennel,
  onHome,
  onAgain,
  courseName = raceCourse(race.track).name,
}: Props) {
  const best = race.standings[0]!
  const me = race.standings.find((x) => x.you)!
  const result = (x: RaceResult['standings'][number]) =>
    x === best && x.seconds !== null
      ? clock(x.seconds)
      : x.seconds !== null && best.seconds !== null
        ? `+${(x.seconds - best.seconds).toFixed(1)} s`
        : `${Math.abs(Math.round(x.meters - me.meters))} m ${x.meters >= me.meters ? 'ahead' : 'behind'}`
  const laps = useMemo(
    () =>
      lapRows(saved?.chart ?? noChart, race.lapTimes ?? [])
        // The last second recorded can be just short of the line.
        .map((lap, i) =>
          race.finished && lap.place !== null && i === race.laps - 1
            ? { ...lap, place: race.place }
            : lap,
        ),
    [saved, race],
  )
  // The best lap panel has the time of a lone lap, but it is left out on the pads and when past Rides can't be read.
  const showLaps = race.laps > 1 || race.trainerActiveSeconds === undefined || saved?.past === null
  return (
    <SummaryPage
      actions={
        onHome && (
          <>
            {race.recording && (
              <ExportFitButton
                hasHeartRate={recordedHeartRate(race.recording)}
                onExport={() => exportRideFit(race.recording!)}
              />
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {onAgain && <Button style={{ flexGrow: 1 }} label="Race again" onPress={onAgain} />}
              <Button
                style={{ flexGrow: 1 }}
                label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'}
                kind="secondary"
                onPress={onHome}
              />
            </View>
          </>
        )
      }
    >
      <H size="title">
        {!race.finished
          ? 'Race left early'
          : race.place === 1
            ? 'You won!'
            : `You finished ${ordinal(race.place)}`}
      </H>
      <P dim>
        {courseName} · {race.laps} lap{race.laps === 1 ? '' : 's'} ·{' '}
        {race.difficulty !== undefined && `Difficulty ${race.difficulty} · `}
        {clock(race.seconds)}
        {race.warmupSeconds > 0 ? ` · ${clock(race.warmupSeconds)} warm-up` : ''}
        {race.cardsEnabled !== false
          ? ` · ${race.cardsPlayed} card${race.cardsPlayed === 1 ? '' : 's'} played`
          : ''}
        {race.finished ? '' : ' · riding Rep kept'}
      </P>
      <Rewards saved={saved}>
        <NewAchievements ids={report.achievements} />
        <RankUp report={report} onKennel={onKennel} />
      </Rewards>
      {race.finished && (
        <Panel>
          <H size="sub">Result</H>
          {race.standings.map((x, i) => (
            <View key={x.name} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P
                style={{
                  fontWeight: x.you ? '800' : '500',
                  color: x.you ? color.primary : color.text,
                }}
              >
                {i + 1}. {x.name}
              </P>
              <P dim>
                {result(x)}
                {x.penaltySeconds ? ` · incl. +${x.penaltySeconds.toFixed(1)} s penalty` : ''}
              </P>
            </View>
          ))}
        </Panel>
      )}
      <RideDetail saved={saved}>
        {showLaps && laps.length > 0 && <LapTable rows={laps} />}
      </RideDetail>
      <RepRow report={report}>
        <RepPanel report={report} />
        <ChainPanel report={report} />
      </RepRow>
    </SummaryPage>
  )
}
