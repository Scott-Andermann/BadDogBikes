import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, View } from 'react-native'
import type { PairedTrainer, Sensors } from '../ble/sensors'
import { art } from '../design/art'
import { color, displayFont, radius, regions, space } from '../design/theme'
import { tuning } from '../progression/tuning'
import { routeById, routes } from '../race/routes'
import { rivalCount } from '../racing/raceDisplay'
import { raceTuning } from '../racing/raceSim'
import { raceStart } from '../racing/raceStart'
import { ConnectScreen } from './ConnectScreen'
import { RaceSetup, type RacePick } from './RaceSetup'
import { raceCourse } from './raceCourse'
import { RoutesPanel } from './RoutesPanel'
import { PlanPreview } from './PlanPreview'
import { padsAllowed } from './pads'
import { ftpNote, type Profile } from './profile'
import { buildRide, rideDurations, rideTypes, type RideType } from './ridePlan'
import { Button, H, P, Panel, ScreenHeader, s } from './ui'

export type RideStart =
  | { mode: 'ftp' }
  | { mode: 'training'; type: RideType; minutes: number; trainer: PairedTrainer | null }
  | { mode: 'race'; pick: RacePick; trainer: PairedTrainer | null }
  | {
      mode: 'route'
      routeId: string
      laps: number
      timeTrial: boolean
      trainer: PairedTrainer | null
    }

type Props = {
  profile: Profile
  sensors: Sensors
  onBack: () => void
  onStart: (start: RideStart) => void
  onDifficulty: (level: number) => void
}

const modes = [
  {
    id: 'training',
    label: 'Training Ride',
    description: 'Follow power targets and take on the Region Boss.',
  },
  {
    id: 'race',
    label: 'Race',
    description: `Race ${rivalCount(raceTuning.fieldSize)} to the finish and play cards earned by riding above FTP.`,
  },
  {
    id: 'route',
    label: 'Route Ride',
    description: 'Take on an imported road and chase your best time.',
  },
] as const

const regionArt = {
  Threshold: art.regionThreshold,
  Endurance: art.regionEndurance,
  'VO2 Max': art.regionVO2,
}

export function RideSetupScreen({ profile, sensors, onBack, onStart, onDifficulty }: Props) {
  const [step, setStep] = useState<'mode' | 'track' | 'connect'>('mode')
  const [mode, setMode] = useState<(typeof modes)[number]['id']>('training')
  const [type, setType] = useState<RideType>('Threshold')
  const [length, setLength] = useState(1)
  const [race, setRace] = useState<RacePick>({
    track: 'furnace',
    laps: 3,
    warmupSeconds: raceStart.defaultWarmupSeconds,
    cardsEnabled: true,
    fieldSize: raceTuning.fieldSize,
  })
  const [routeId, setRouteId] = useState<string | null>(routes[0]?.id ?? null)
  const [laps, setLaps] = useState(1)
  const [timeTrial, setTimeTrial] = useState(false)

  const route = routeId === null ? undefined : routeById(routeId)
  const startLabel = mode === 'race' ? 'Start Race' : 'Start Ride'

  function start(trainer: PairedTrainer | null) {
    // No browser Bluetooth, or a trainer lost since setup: without the pads there is nothing to ride on.
    if (!trainer && !padsAllowed) return setStep('connect')
    if (mode === 'training') onStart({ mode, type, minutes: rideDurations[type][length]!, trainer })
    else if (mode === 'race')
      onStart({
        mode,
        pick: { ...race, laps: Math.min(race.laps, raceCourse(race.track).maxLaps) },
        trainer,
      })
    else if (route)
      onStart({ mode, routeId: route.id, laps, timeTrial: timeTrial && !!route.loop, trainer })
  }
  function ready() {
    const trainer = sensors.trainer()
    if (sensors.available && !trainer) setStep('connect')
    else start(trainer)
  }

  if (step === 'connect') {
    return (
      <ConnectScreen
        sensors={sensors}
        startLabel={startLabel}
        onBack={() => setStep('track')}
        onStart={start}
      />
    )
  }
  if (step === 'mode') {
    return (
      <View style={{ flex: 1, backgroundColor: color.background }}>
        <ScreenHeader title="Choose a ride" onBack={onBack} />
        <ScrollView contentContainerStyle={s.page}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onStart({ mode: 'ftp' })}
            style={({ pressed }) => [
              s.panel,
              { gap: space.xs, opacity: pressed ? 0.75 : 1 },
              !profile.ftpTested && { backgroundColor: color.warning },
            ]}
          >
            {profile.ftpTested ? (
              <H>FTP Test</H>
            ) : (
              <Text style={{ color: color.onPrimary, fontFamily: displayFont, fontSize: 26 }}>
                FTP Test
              </Text>
            )}
            <P
              dim={profile.ftpTested}
              style={profile.ftpTested ? undefined : { color: color.onPrimary }}
            >
              {profile.ftpTested
                ? 'Take the Ramp Test again to update your FTP.'
                : 'Start here. About 25 minutes sets the right watts for every ride.'}
            </P>
            <P
              dim={profile.ftpTested}
              style={profile.ftpTested ? undefined : { color: color.onPrimary }}
            >
              Finishing a Ramp Test starts every Depth again at 1.
            </P>
          </Pressable>
          {modes.map((option) => (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              onPress={() => {
                setMode(option.id)
                setStep('track')
              }}
              style={({ pressed }) => [s.panel, { gap: space.xs, opacity: pressed ? 0.75 : 1 }]}
            >
              <H>{option.label}</H>
              <P dim>{option.description}</P>
            </Pressable>
          ))}
          <P dim style={{ fontSize: 14 }}>
            FTP {profile.ftp} W. {ftpNote(profile)}
          </P>
        </ScrollView>
      </View>
    )
  }
  if (mode === 'race') {
    return (
      <RaceSetup
        rider={profile}
        difficulty={profile.raceDifficulty}
        onDifficulty={onDifficulty}
        pick={race}
        onPick={setRace}
        onBack={() => setStep('mode')}
        onStart={ready}
      />
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <ScreenHeader
        title={mode === 'route' ? 'Choose a route' : 'Choose a track'}
        onBack={() => setStep('mode')}
      />
      <ScrollView contentContainerStyle={s.page}>
        {mode === 'route' && (
          <RoutesPanel
            routes={routes}
            bests={profile.routeBests}
            selectedId={routeId}
            onSelect={(id) => {
              setRouteId(id)
              if (id !== routeId) setLaps(1)
            }}
            laps={laps}
            onLaps={setLaps}
            timeTrial={timeTrial}
            onTimeTrial={setTimeTrial}
          />
        )}
        {mode === 'training' && (
          <>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Track"
              style={{ gap: space.sm }}
            >
              {(Object.keys(rideTypes) as RideType[]).map((option) => {
                const chosen = option === type
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: chosen }}
                    onPress={() => setType(option)}
                    style={{
                      minHeight: 108,
                      justifyContent: 'flex-end',
                      borderRadius: radius.panel,
                      borderWidth: 2,
                      borderColor: chosen ? regions[option].accent : color.raised,
                      overflow: 'hidden',
                    }}
                  >
                    <Image
                      source={regionArt[option]}
                      resizeMode="cover"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                      }}
                    />
                    <View style={{ backgroundColor: '#180F24DD', padding: space.sm }}>
                      <Text
                        style={{ color: regions[option].accent, fontWeight: '800', fontSize: 17 }}
                      >
                        {chosen ? '✓ ' : ''}
                        {rideTypes[option].region}
                      </Text>
                      <P>
                        {option} · Depth {profile.depths[option]}
                        {profile.depths[option] >= tuning.depthGoal
                          ? ' ✓'
                          : ` of ${tuning.depthGoal}`}
                      </P>
                    </View>
                  </Pressable>
                )
              })}
            </View>
            <Panel>
              <H size="sub">Ride length</H>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Ride length"
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}
              >
                {rideDurations[type].map((duration, index) => (
                  <Pressable
                    key={duration}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: length === index }}
                    onPress={() => setLength(index)}
                    style={[
                      s.button,
                      {
                        flexGrow: 1,
                        paddingHorizontal: space.sm,
                        backgroundColor: color.raised,
                        borderWidth: 2,
                        borderColor: length === index ? color.primary : color.raised,
                      },
                    ]}
                  >
                    <P>{duration} min</P>
                  </Pressable>
                ))}
              </View>
              <P dim>{rideTypes[type].hint}</P>
            </Panel>
            {/* The same inputs App starts the Ride with, so this is what gets ridden. */}
            <PlanPreview
              plan={
                buildRide({
                  type,
                  minutes: rideDurations[type][length]!,
                  depth: profile.depths[type],
                  ftp: profile.ftp,
                  seed: profile.rideCount,
                  demo: false,
                }).credited
              }
            />
          </>
        )}
      </ScrollView>
      <View style={s.page}>
        <Button
          label={startLabel}
          disabled={mode === 'route' && !route}
          onPress={ready}
          style={{ minHeight: 64 }}
        />
      </View>
    </View>
  )
}
