import { ScrollView, View } from 'react-native'
import { color, space } from '../design/theme'
import { clock, lapClock, ordinal } from '../racing/raceDisplay'
import { ExportFitButton, recordedHeartRate } from './ExportFitButton'
import { exportRideFit } from './exportRideFit'
import type { RaceResult, Earnings } from './profile'
import { raceCourse } from './raceCourse'
import { RankUp, RepPanel } from './repPanels'
import { Button, H, P, Panel } from './ui'

type Props = { race: RaceResult; report: Earnings; onKennel?: () => void; onHome?: () => void; onAgain?: () => void; courseName?: string }

export function RaceSummaryScreen({ race, report, onKennel, onHome, onAgain, courseName = raceCourse(race.track).name }: Props) {
  const best = race.standings[0]!
  const me = race.standings.find((x) => x.you)!
  const result = (x: RaceResult['standings'][number]) =>
    x === best && x.seconds !== null ? clock(x.seconds)
    : x.seconds !== null && best.seconds !== null ? `+${(x.seconds - best.seconds).toFixed(1)} s`
    : `${Math.abs(Math.round(x.meters - me.meters))} m ${x.meters >= me.meters ? 'ahead' : 'behind'}`
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <H size="title">{!race.finished ? 'Race left early' : race.place === 1 ? 'You won!' : `You finished ${ordinal(race.place)}`}</H>
      <P dim>{courseName} · {race.laps} lap{race.laps === 1 ? '' : 's'} · {race.difficulty !== undefined && `Difficulty ${race.difficulty} · `}{clock(race.seconds)}{race.warmupSeconds > 0 ? ` · ${clock(race.warmupSeconds)} warm-up` : ''}{race.cardsEnabled !== false ? ` · ${race.cardsPlayed} card${race.cardsPlayed === 1 ? '' : 's'} played` : ''}{race.finished ? '' : ' · riding Rep kept'}</P>
      <RankUp report={report} onKennel={onKennel} />
      {race.finished && (
        <Panel>
          <H size="sub">Result</H>
          {race.standings.map((x, i) => (
            <View key={x.name} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P style={{ fontWeight: x.you ? '800' : '500', color: x.you ? color.primary : color.text }}>{i + 1}. {x.name}</P>
              <P dim>{result(x)}{x.penaltySeconds ? ` · incl. +${x.penaltySeconds.toFixed(1)} s penalty` : ''}</P>
            </View>
          ))}
        </Panel>
      )}
      {!!race.lapTimes?.length && (
        <Panel>
          <H size="sub">Your lap times</H>
          {race.lapTimes.map((seconds, index) => (
            <View key={index} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P>Lap {index + 1}{seconds === Math.min(...race.lapTimes!) ? ' · Best lap' : ''}</P>
              <P>{lapClock(seconds)}</P>
            </View>
          ))}
        </Panel>
      )}
      <RepPanel report={report} />
      {race.recording && <ExportFitButton hasHeartRate={recordedHeartRate(race.recording)} onExport={() => exportRideFit(race.recording!)} />}
      {onAgain && <Button label="Race again" onPress={onAgain} />}
      {onHome && <Button label={report.newOffers.length > 0 ? 'Decide later · Home' : 'Home'} kind="secondary" onPress={onHome} />}
    </ScrollView>
  )
}
