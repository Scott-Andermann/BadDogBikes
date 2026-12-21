import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space, touch } from '../design/theme'
import { rankForRep, rankName } from '../progression/club'
import { routeById } from '../race/routes'
import { lapClock } from '../racing/raceDisplay'
import type { Profile } from './profile'
import { raceCourse } from './raceCourse'
import { recordsFromRides } from './recordsHall'
import { loadRides, type RideEntry } from './rideHistory'
import { rideTypes, type RideType } from './ridePlan'
import { formatKm, formatLaps, formatTime } from './routeFormat'
import { Button, H, Icon, P, Panel, ScreenHeader, s } from './ui'

type Props = {
  profile: Profile
  pendingRideSaves: Promise<void>
  onBack: () => void
  onHistory: () => void
  onRide: (ride: RideEntry) => void
}

const bossRegions = Object.keys(rideTypes) as RideType[]
const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : noun === 'finish' ? 'es' : 's'}`

function RecordLink({ label, detail, onPress }: { label: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the saved ride summary" onPress={onPress}
      style={({ pressed }) => ({ minHeight: touch.minimum, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <P>{label} ›</P>
      <P dim>{detail}</P>
    </Pressable>
  )
}

export function RecordsHallScreen({ profile, pendingRideSaves, onBack, onHistory, onRide }: Props) {
  const [rides, setRides] = useState<RideEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { pendingRideSaves.then(loadRides).then(setRides, () => setFailed(true)) }, [pendingRideSaves])
  const rank = rankForRep(profile.rep)
  const stats = rides && recordsFromRides(rides)
  const bossClears = stats ? [...stats.bosses.values()].reduce((total, boss) => total + boss.clears, 0) : 0

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <ScreenHeader title="Records Hall" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md }}>
        <Panel>
          <H size="sub">Club progress</H>
          <P>{rankName(rank)} · Rank {rank} · {profile.rep.toLocaleString()} Rep</P>
        </Panel>
        {failed ? (
          <P dim>Your saved ride records could not be read.</P>
        ) : !stats ? (
          <ActivityIndicator color={color.primary} />
        ) : (
          <>
            <Panel>
              <H size="sub">Trainer totals</H>
              <P>In-app distance · {stats.virtualDistanceMeters === null ? 'Unavailable' : formatKm(stats.virtualDistanceMeters)}</P>
              <P>Trainer distance · {stats.trainerDistanceMeters === null ? 'Unavailable' : formatKm(stats.trainerDistanceMeters)}</P>
              <P>Active trainer time · {stats.trainerActiveSeconds === null ? 'Unavailable' : formatTime(stats.trainerActiveSeconds)}</P>
              {stats.trainerDistanceRides < stats.trainerRides && (
                <P dim>Distance recorded on {stats.trainerDistanceRides} of {stats.trainerRides} trainer rides.</P>
              )}
            </Panel>
            <Panel>
              <H size="sub">Boss trophies</H>
              <P dim>{stats.bosses.size} of {bossRegions.length} bosses beaten · {bossClears} total clears</P>
              {bossRegions.map((type) => {
                const { region, boss } = rideTypes[type]
                const record = stats.bosses.get(type)
                return (
                  <View key={type} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                    {record && <Icon source={icons.boss} size={28} />}
                    <View style={{ flex: 1 }}>
                      {record ? (
                        <>
                          <RecordLink label={boss.name}
                            detail={`${region} · ${record.clears} ${record.clears === 1 ? 'clear' : 'clears'} · Best depth ${record.deepest.depth}`}
                            onPress={() => onRide(record.deepest)} />
                          <P dim>First cleared {new Date(record.first.finishedAtMs).toLocaleDateString()}</P>
                        </>
                      ) : (
                        <>
                          <P>{boss.name}</P>
                          <P dim>{region} · Awaiting first clear</P>
                        </>
                      )}
                    </View>
                  </View>
                )
              })}
            </Panel>
            <Panel>
              <H size="sub">Races</H>
              <P>{countLabel(stats.raceWins, 'win')} · {countLabel(stats.racePodiums, 'podium')} · {countLabel(stats.raceFinishes, 'finish')}</P>
              {stats.raceBests.map((ride) => (
                <RecordLink key={ride.id} label={ride.summary?.courseName ?? raceCourse(ride.course).name}
                  detail={`${formatLaps(ride.laps)} · Best ${formatTime(ride.seconds)}`} onPress={() => onRide(ride)} />
              ))}
            </Panel>
            <Panel>
              <H size="sub">Route bests</H>
              {stats.raceLapBests.map(({ ride, seconds }) => {
                const course = ride.kind === 'race' ? ride.course : ride.routeId
                const name = ride.kind === 'race' ? ride.summary?.courseName ?? raceCourse(ride.course).name : ride.summary?.layout.name ?? routeById(ride.routeId)?.name ?? ride.routeId
                return (
                  <Pressable key={`lap-${course}`} accessibilityRole="button" accessibilityHint="Opens the saved ride summary"
                    onPress={() => onRide(ride)} style={({ pressed }) => ({ minHeight: touch.minimum, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={s.body}>{name} · {lapClock(seconds)} · {new Date(ride.finishedAtMs).toLocaleDateString()} ›</Text>
                  </Pressable>
                )
              })}
              {stats.routeBests.length === 0 && stats.raceLapBests.length === 0 && <P dim>Finish a Race or Route Ride to set your first best.</P>}
              {stats.routeBests.map((ride) => (
                <RecordLink key={ride.id} label={ride.summary?.layout.name ?? routeById(ride.routeId)?.name ?? ride.routeId}
                  detail={`${formatLaps(ride.laps)} · ${formatTime(ride.finishSeconds)}`} onPress={() => onRide(ride)} />
              ))}
            </Panel>
          </>
        )}
        <Button kind="secondary" label="Ride history" onPress={onHistory} />
      </ScrollView>
    </View>
  )
}
