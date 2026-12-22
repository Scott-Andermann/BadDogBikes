import { ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space } from '../design/theme'
import { ramp, validFtp } from '../game/rampTest'
import { rankForRep, rankName } from '../progression/club'
import { tuning } from '../progression/tuning'
import type { Earnings, RampRide } from './profile'
import { Button, H, IconRow, P, Panel } from './ui'

type Props = {
  ride: RampRide
  earnings: Earnings
  /** The FTP every Plan uses until the rider accepts the new one. */
  currentFtp: number
  onAccept?: (ftp: number) => void
  onKeep?: () => void
}

export function RampSummaryScreen({ ride, earnings, currentFtp, onAccept, onKeep }: Props) {
  const ftp = !ride.demo && ride.ftp !== null && validFtp(ride.ftp) ? ride.ftp : null
  const change = ftp === null ? 0 : ftp - currentFtp
  const rank = rankForRep(earnings.repAfter)
  const offers = earnings.newOffers.filter((o) => !o.bonus).length
  const bonus = earnings.newOffers.some((o) => o.bonus)

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <H size="title">{ride.demo ? 'Ramp Test demo' : ftp === null ? 'Ramp Test stopped' : 'Ramp Test done'}</H>

      <Panel>
        {ftp === null ? (
          <>
            <H size="sub">No new FTP</H>
            <P dim>{ride.demo ? `${ride.ftp === null ? '' : `The demo rider scored ${ride.ftp} W. `}Connect a trainer to measure your own FTP. ${onKeep ? `It stays at ${currentFtp} W.` : ''}` : onKeep ? `Ride at least a minute, and stay with the Pacer until you drop, to get a result. Your FTP stays at ${currentFtp} W.` : `FTP before this test was ${currentFtp} W.`}</P>
            {onKeep && <Button label="Home" onPress={onKeep} />}
          </>
        ) : (
          <>
            <P dim>{onAccept ? 'Your new FTP' : 'Measured FTP'}</P>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md }}>
              <Text style={{ color: color.text, fontSize: 48, fontWeight: '800', letterSpacing: -1 }}>{ftp} W</Text>
              <Text style={{ color: change < 0 ? color.warning : color.connected, fontSize: 18, fontWeight: '700' }}>
                {change === 0 ? 'no change' : `${change > 0 ? '+' : '−'}${Math.abs(change)} W`}
              </Text>
            </View>
            <P dim>{Math.round(ramp.ftpShare * 100)}% of your best minute, {ride.bestMinuteWatts} W.{onAccept ? ' Use it and every future Ride is set from it.' : ` FTP before the test was ${currentFtp} W.`}</P>
            {onAccept && <Button label={`Use ${ftp} W`} onPress={() => onAccept(ftp)} />}
            {onKeep && <Button label={`Keep ${currentFtp} W`} kind="secondary" onPress={onKeep} />}
          </>
        )}
      </Panel>

      {ftp !== null && (onAccept || bonus) && (
        <Panel>
          <H size="sub">{onAccept ? 'Every Depth starts again at 1' : 'FTP test rewards'}</H>
          {onAccept && <P dim>Reach Depth {tuning.depthGoal} in a Region for a bonus prize.</P>}
          {bonus && <P>FTP test bonus earned.{onAccept ? ' Pick it in the Garage.' : ''}</P>}
        </Panel>
      )}

      <Panel>
        <H size="sub">+{earnings.rep.total.toLocaleString()} Rep</H>
        <P dim>{ride.minutesRidden} min ridden{earnings.rep.chainRep > 0 ? ` · +${earnings.rep.chainRep} for the Chain` : ''}</P>
        <IconRow source={icons.chain}><P>Chain {earnings.chainAfter}</P></IconRow>
        {rank > rankForRep(earnings.repBefore) && (
          <P>Rank {rank} · {rankName(rank)}{offers > 0 ? `. ${offers} new Offer${offers > 1 ? 's' : ''} in the Garage.` : ''}</P>
        )}
      </Panel>
    </ScrollView>
  )
}
