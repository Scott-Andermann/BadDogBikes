import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { chart, color, space, touch } from '../design/theme'
import { rankForRep, rankName } from '../progression/club'
import { routeById } from '../race/routes'
import { lapClock } from '../racing/raceDisplay'
import { AchievementList } from './AchievementPanels'
import { Columns } from './charts/Columns'
import { missing, Small } from './detail/parts'
import { describeMilestone, durations, onTrainer, peaksKnown, shortDate } from './milestones'
import type { Profile } from './profile'
import { nextMilestones, powerBests, totals, weeklyLoad, type PowerBest } from './progress'
import { raceCourse } from './raceCourse'
import { recordsFromRides } from './recordsHall'
import { followRides, type RideEntry } from './rideHistory'
import { rideTypes, type RideType } from './ridePlan'
import { formatKm, formatLaps, formatTime } from './routeFormat'
import { Bar, Button, H, Icon, P, Panel, ScreenHeader, s } from './ui'

type Props = {
  profile: Profile
  pendingRideSaves: Promise<void>
  onBack: () => void
  onHistory: () => void
  onRide: (ride: RideEntry) => void
}

const bossRegions = Object.keys(rideTypes) as RideType[]
const countLabel = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : noun === 'finish' ? 'es' : 's'}`

function RecordLink({
  label,
  detail,
  onPress,
}: {
  label: string
  detail: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the saved ride summary"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touch.minimum,
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <P>{label} ›</P>
      <P dim>{detail}</P>
    </Pressable>
  )
}

const Tile = ({ label, value, unit }: { label: string; value: string; unit: string }) => (
  <View style={{ flex: 1 }}>
    <Small>{label}</Small>
    <Text style={{ color: color.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }}>
      {value} <Small style={{ fontSize: 14, fontWeight: '600' }}>{unit}</Small>
    </Text>
  </View>
)

const hoursAndMinutes = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** A best power, which opens the Ride that set it. */
function BestCell({
  best,
  what,
  onRide,
}: {
  best: PowerBest['allTime']
  what: string
  onRide: Props['onRide']
}) {
  const cell = {
    flex: 1,
    minHeight: touch.minimum,
    alignItems: 'flex-end',
    justifyContent: 'center',
  } as const
  const value = { color: color.text, fontSize: 15, fontVariant: ['tabular-nums' as const] }
  if (!best)
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${what}: none yet`}
        style={cell}
      >
        <Text style={value}>{missing}</Text>
      </View>
    )
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onRide(best.ride)}
      accessibilityLabel={`${what}: ${best.watts} watts. Opens the Ride of ${shortDate(best.ride.finishedAtMs)}.`}
      style={({ pressed }) => [cell, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={value}>{best.watts} W ›</Text>
    </Pressable>
  )
}

/** How the rider is getting on over time. */
function Progress({ rides, onRide }: { rides: RideEntry[]; onRide: Props['onRide'] }) {
  if (!rides.some(onTrainer))
    return (
      <Panel>
        <P dim>Finish a Ride on your trainer to see your progress.</P>
      </Panel>
    )
  const now = new Date()
  const weeks = weeklyLoad(rides, now)
  const { month, year } = totals(rides, now)
  const thisWeek = Math.round(weeks.at(-1)!.load)
  return (
    <>
      <Panel>
        <View>
          <H size="sub">Weekly Load</H>
          <Small>Time and intensity in one number</Small>
        </View>
        <Columns
          height={120}
          format={(load) => String(Math.round(load))}
          label={`Weekly Load over ${weeks.length} weeks. This week ${thisWeek}, highest ${Math.round(Math.max(...weeks.map((week) => week.load)))}.`}
          columns={weeks.map(({ monday, load }, i) => ({
            label:
              i === weeks.length - 1
                ? 'This week'
                : shortDate(new Date(`${monday}T12:00`).getTime()),
            value: load,
          }))}
        />
      </Panel>
      <Panel>
        <H size="sub">Totals</H>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <Tile label="This month" value={hoursAndMinutes(month.seconds)} unit="hours" />
          <Tile
            label="This year"
            value={Math.floor(year.meters / 1000).toLocaleString()}
            unit="km"
          />
        </View>
      </Panel>
      <Panel>
        <View>
          <H size="sub">Best power</H>
          {!peaksKnown(rides.filter(onTrainer)) && <Small>Still reading older Rides.</Small>}
        </View>
        <View>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }} />
            {['90 days', 'All time'].map((head) => (
              <Small key={head} style={{ flex: 1, textAlign: 'right' }}>
                {head}
              </Small>
            ))}
          </View>
          {powerBests(rides, now).map(({ seconds, days90, allTime }) => (
            <View
              key={seconds}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderTopWidth: 1,
                borderTopColor: color.raised,
              }}
            >
              <Text style={{ flex: 1, color: color.text, fontSize: 15 }}>{durations[seconds]}</Text>
              <BestCell
                best={days90}
                what={`Best ${durations[seconds]} power in 90 days`}
                onRide={onRide}
              />
              <BestCell
                best={allTime}
                what={`Best ${durations[seconds]} power ever`}
                onRide={onRide}
              />
            </View>
          ))}
        </View>
      </Panel>
      <Panel>
        <H size="sub">Next milestones</H>
        {nextMilestones(rides).map(({ kind, value, target }) => (
          <View key={kind} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
              <Text style={{ color: color.text, fontSize: 14 }}>
                {describeMilestone({ kind, value: target }).title}
              </Text>
              <Small>
                {kind === 'distance' ? `${Math.floor(value / 1000).toLocaleString()} km` : value}
              </Small>
            </View>
            <Bar value={value} max={target} tint={chart.rider} height={8} />
          </View>
        ))}
      </Panel>
    </>
  )
}

export function RecordsHallScreen({ profile, pendingRideSaves, onBack, onHistory, onRide }: Props) {
  const [rides, setRides] = useState<RideEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    pendingRideSaves.then(() => followRides(setRides)).catch(() => setFailed(true))
  }, [pendingRideSaves])
  const rank = rankForRep(profile.rep)
  const stats = rides && recordsFromRides(rides)
  const bossClears = stats
    ? [...stats.bosses.values()].reduce((total, boss) => total + boss.clears, 0)
    : 0

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <ScreenHeader title="Records Hall" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md }}>
        <Panel>
          <H size="sub">Club progress</H>
          <P>
            {rankName(rank)} · Rank {rank} · {profile.rep.toLocaleString()} Rep
          </P>
        </Panel>
        {profile.achievements && <AchievementList saved={profile.achievements} />}
        {failed ? (
          <P dim>Your saved ride records could not be read.</P>
        ) : !stats ? (
          <ActivityIndicator color={color.primary} />
        ) : (
          <>
            <Progress rides={rides!} onRide={onRide} />
            <Panel>
              <H size="sub">Trainer totals</H>
              <P>
                In-app distance ·{' '}
                {stats.virtualDistanceMeters === null
                  ? 'Unavailable'
                  : formatKm(stats.virtualDistanceMeters)}
              </P>
              <P>
                Trainer distance ·{' '}
                {stats.trainerDistanceMeters === null
                  ? 'Unavailable'
                  : formatKm(stats.trainerDistanceMeters)}
              </P>
              <P>
                Active trainer time ·{' '}
                {stats.trainerActiveSeconds === null
                  ? 'Unavailable'
                  : formatTime(stats.trainerActiveSeconds)}
              </P>
              {stats.trainerDistanceRides < stats.trainerRides && (
                <P dim>
                  Distance recorded on {stats.trainerDistanceRides} of {stats.trainerRides} trainer
                  rides.
                </P>
              )}
            </Panel>
            <Panel>
              <H size="sub">Boss trophies</H>
              <P dim>
                {stats.bosses.size} of {bossRegions.length} bosses beaten · {bossClears} total
                clears
              </P>
              {bossRegions.map((type) => {
                const { region, boss } = rideTypes[type]
                const record = stats.bosses.get(type)
                return (
                  <View
                    key={type}
                    style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}
                  >
                    {record && <Icon source={icons.boss} size={28} />}
                    <View style={{ flex: 1 }}>
                      {record ? (
                        <>
                          <RecordLink
                            label={boss.name}
                            detail={`${region} · ${record.clears} ${record.clears === 1 ? 'clear' : 'clears'} · Best depth ${record.deepest.depth}`}
                            onPress={() => onRide(record.deepest)}
                          />
                          <P dim>
                            First cleared {new Date(record.first.finishedAtMs).toLocaleDateString()}
                          </P>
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
              <P>
                {countLabel(stats.raceWins, 'win')} · {countLabel(stats.racePodiums, 'podium')} ·{' '}
                {countLabel(stats.raceFinishes, 'finish')}
              </P>
              {stats.raceBests.map((ride) => (
                <RecordLink
                  key={ride.id}
                  label={ride.summary?.courseName ?? raceCourse(ride.course).name}
                  detail={`${formatLaps(ride.laps)} · Best ${formatTime(ride.seconds)}`}
                  onPress={() => onRide(ride)}
                />
              ))}
            </Panel>
            <Panel>
              <H size="sub">Route bests</H>
              {stats.raceLapBests.map(({ ride, seconds }) => {
                const course = ride.kind === 'race' ? ride.course : ride.routeId
                const name =
                  ride.kind === 'race'
                    ? (ride.summary?.courseName ?? raceCourse(ride.course).name)
                    : (ride.summary?.layout.name ?? routeById(ride.routeId)?.name ?? ride.routeId)
                return (
                  <Pressable
                    key={`lap-${course}`}
                    accessibilityRole="button"
                    accessibilityHint="Opens the saved ride summary"
                    onPress={() => onRide(ride)}
                    style={({ pressed }) => ({
                      minHeight: touch.minimum,
                      justifyContent: 'center',
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text numberOfLines={1} adjustsFontSizeToFit style={s.body}>
                      {name} · {lapClock(seconds)} ·{' '}
                      {new Date(ride.finishedAtMs).toLocaleDateString()} ›
                    </Text>
                  </Pressable>
                )
              })}
              {stats.routeBests.length === 0 && stats.raceLapBests.length === 0 && (
                <P dim>Finish a Race or Route Ride to set your first best.</P>
              )}
              {stats.routeBests.map((ride) => (
                <RecordLink
                  key={ride.id}
                  label={ride.summary?.layout.name ?? routeById(ride.routeId)?.name ?? ride.routeId}
                  detail={`${formatLaps(ride.laps)} · ${formatTime(ride.finishSeconds)}`}
                  onPress={() => onRide(ride)}
                />
              ))}
            </Panel>
          </>
        )}
        <Button kind="secondary" label="Ride history" onPress={onHistory} />
      </ScrollView>
    </View>
  )
}
