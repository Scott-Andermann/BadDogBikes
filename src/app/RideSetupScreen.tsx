import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, View } from 'react-native'
import { art } from '../design/art'
import { color, radius, regions, space } from '../design/theme'
import { catalog, item } from '../progression/catalog'
import { tuning } from '../progression/tuning'
import { routeById, routes } from '../race/routes'
import { PairingScreen, type PairedTrainer } from './PairingScreen'
import { RaceSetup, type RaceChoice } from './RaceSetup'
import { raceCourse } from './raceCourse'
import { formatLaps } from './routeFormat'
import { RoutesPanel } from './RoutesPanel'
import type { Rider } from './RideScreen'
import type { Profile } from './profile'
import { buildRide, rideDurations, rideTypes, type BuiltRide, type RideType } from './ridePlan'
import { Button, H, ItemPicture, P, Panel, s } from './ui'

export type RideStart =
  | { mode: 'training'; ride: BuiltRide; rider: Rider | PairedTrainer }
  | { mode: 'race'; choice: RaceChoice; trainer: PairedTrainer | null }
  | { mode: 'route'; routeId: string; laps: number }

type Props = {
  profile: Profile
  onBack: () => void
  onWeight: (kg: number) => void
  onStart: (start: RideStart, dogId: string) => void
}

const modes = [
  { id: 'training', label: 'Training Ride', description: 'Follow power targets and take on the Region Boss.' },
  { id: 'race', label: 'Race', description: 'Race three rivals to the finish and play cards earned by riding above FTP.' },
  { id: 'route', label: 'Route Ride', description: 'Take on an imported road and chase your best time.' },
] as const
type Mode = typeof modes[number]['id']

const regionArt = { Threshold: art.regionThreshold, Endurance: art.regionEndurance, 'VO2 Max': art.regionVO2 }
const riders: Record<Rider, string> = { pads: 'On-screen pads', perfect: 'Perfect', fading: 'Fading', 'cadence-collapse': 'Cadence collapse', 'disconnect-reconnect': 'Disconnect' }

export function RideSetupScreen({ profile, onBack, onWeight, onStart }: Props) {
  const [step, setStep] = useState<'mode' | 'track' | 'avatar'>('mode')
  const [mode, setMode] = useState<Mode>('training')
  const [type, setType] = useState<RideType>('Threshold')
  const [length, setLength] = useState(1)
  const [race, setRace] = useState<RaceChoice>({ track: 'furnace', laps: 3, voice: false, clock: 1, onTrainer: false })
  const [routeId, setRouteId] = useState<string | null>(routes[0]?.id ?? null)
  const [laps, setLaps] = useState(1)
  const [dogId, setDogId] = useState(profile.rig.dog)
  const [short, setShort] = useState(true)
  const [rider, setRider] = useState<Rider>('pads')
  const [demoOpen, setDemoOpen] = useState(false)
  const [pairing, setPairing] = useState(false)

  const route = routeId === null ? undefined : routeById(routeId)
  const minutes = rideDurations[type][length]!
  const title = modes.find((option) => option.id === mode)!.label
  const startLabel = mode === 'race' ? 'Start Race' : 'Start Ride'
  const selection = mode === 'training'
    ? `${rideTypes[type].region} · ${type} · ${minutes} min`
    : mode === 'race'
      ? `${raceCourse(race.track).name} · ${race.laps} ${race.laps === 1 ? 'lap' : 'laps'}`
      : route && `${route.name}${laps > 1 ? ` · ${formatLaps(laps)}` : ''}`

  function start(trainer: PairedTrainer | null) {
    switch (mode) {
      case 'training': {
        const ride = buildRide({ type, minutes, depth: profile.depths[type], ftp: profile.ftp, seed: profile.rideCount, demo: !trainer && short })
        onStart({ mode, ride, rider: trainer ?? rider }, dogId)
        break
      }
      case 'race':
        onStart({ mode, choice: { ...race, clock: trainer ? 1 : race.clock, onTrainer: trainer !== null }, trainer }, dogId)
        break
      case 'route':
        if (route) onStart({ mode, routeId: route.id, laps }, dogId)
        break
    }
  }

  if (pairing) {
    return <PairingScreen startLabel={startLabel} onBack={() => setPairing(false)} onStart={start} />
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <ScrollView key={step} contentContainerStyle={{ width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.md }}>
        {step === 'mode' && (
          <>
            <H size="title">Choose a ride type</H>
            {modes.map((option) => (
              <Pressable key={option.id} accessibilityRole="button" onPress={() => { setMode(option.id); setStep('track') }}
                style={({ pressed }) => [s.panel, { opacity: pressed ? 0.75 : 1 }]}>
                <H>{option.label}</H>
                <P dim>{option.description}</P>
              </Pressable>
            ))}
          </>
        )}
        {step === 'track' && (
          <>
            <P dim>{title}</P>
            <H size="title">{mode === 'route' ? 'Choose a route' : 'Choose a track'}</H>
            {mode === 'race' && <RaceSetup rider={profile} choice={race} onChange={(change) => setRace((current) => ({ ...current, ...change }))} />}
            {mode === 'route' && <RoutesPanel routes={routes} bests={profile.routeBests} riderKg={profile.riderKg} onWeight={onWeight} selectedId={routeId} onSelect={(id) => { setRouteId(id); if (id !== routeId) setLaps(1) }} laps={laps} onLaps={setLaps} />}
            {mode === 'training' && (
              <>
                <View accessibilityRole="radiogroup" accessibilityLabel="Track" style={{ gap: space.sm }}>
                  {(Object.keys(rideTypes) as RideType[]).map((option) => {
                    const chosen = option === type
                    return (
                      <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={() => setType(option)}
                        style={{ minHeight: 108, justifyContent: 'flex-end', borderRadius: radius.panel, borderWidth: 2, borderColor: chosen ? regions[option].accent : color.raised, overflow: 'hidden' }}>
                        <Image source={regionArt[option]} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
                        <View style={{ backgroundColor: '#180F24DD', padding: space.sm }}>
                          <Text style={{ color: regions[option].accent, fontWeight: '800', fontSize: 17 }}>{chosen ? '✓ ' : ''}{rideTypes[option].region}</Text>
                          <P>{option} · Depth {profile.depths[option]}{profile.depths[option] >= tuning.depthGoal ? ' ✓' : ` of ${tuning.depthGoal}`}</P>
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
                <Panel>
                  <H size="sub">Ride length</H>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Ride length" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                    {rideDurations[type].map((duration, index) => (
                      <Pressable key={duration} accessibilityRole="radio" accessibilityState={{ checked: length === index }} onPress={() => setLength(index)}
                        style={[s.button, { flexGrow: 1, paddingHorizontal: space.sm, backgroundColor: color.raised, borderWidth: 2, borderColor: length === index ? color.primary : color.raised }]}>
                        <P>{duration} min</P>
                      </Pressable>
                    ))}
                  </View>
                  <P dim>{rideTypes[type].hint}</P>
                </Panel>
              </>
            )}
          </>
        )}
        {step === 'avatar' && (
          <>
            <P dim>{title} · {selection}</P>
            <H size="title">Choose an avatar</H>
            <View accessibilityRole="radiogroup" accessibilityLabel="Dog avatar" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {catalog.filter((entry) => entry.slot === 'dog' && profile.owned.includes(entry.id)).map((dog) => (
                <Pressable key={dog.id} accessibilityRole="radio" accessibilityState={{ checked: dogId === dog.id }} onPress={() => setDogId(dog.id)}
                  style={[s.panel, { flexBasis: 132, flexGrow: 1, alignItems: 'center', borderWidth: 2, borderColor: dogId === dog.id ? dog.color : color.raised }]}>
                  <ItemPicture entry={dog} size={80} />
                  <Text style={{ color: color.text, textAlign: 'center', fontWeight: '800' }}>{dogId === dog.id ? '✓ ' : ''}{dog.name}</Text>
                </Pressable>
              ))}
            </View>
            {mode === 'training' && (
              <>
                <P dim>{item(dogId).perkText}</P>
                <Button kind="secondary" label={demoOpen ? 'Hide demo controls' : 'Demo controls'} onPress={() => setDemoOpen(!demoOpen)} />
                {demoOpen && (
                  <Panel>
                    <Button kind="secondary" label={short ? '✓ Short demo Ride' : 'Short demo Ride'} onPress={() => setShort(!short)} />
                    <P dim>{short ? 'Each Challenge lasts 60 s and earns the Rep of the full Ride.' : 'Rides run at full length, in real time.'}</P>
                    <H size="sub">Who pedals</H>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                      {(Object.keys(riders) as Rider[]).map((option) => (
                        <Button key={option} kind="secondary" label={`${option === rider ? '✓ ' : ''}${riders[option]}`} onPress={() => setRider(option)} />
                      ))}
                    </View>
                  </Panel>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
        <Button kind="secondary" label="Back" onPress={() => {
          if (step === 'mode') onBack()
          else setStep(step === 'track' ? 'mode' : 'track')
        }} />
        {step === 'track' && <Button style={{ flex: 1 }} label="Choose avatar" disabled={mode === 'route' && !route} onPress={() => setStep('avatar')} />}
        {step === 'avatar' && (
          <View style={{ flex: 1, gap: space.sm }}>
            {mode !== 'route' && <Button kind="secondary" label="Use Bluetooth trainer" onPress={() => setPairing(true)} />}
            <Button label={mode === 'training' && short ? 'Start demo ride' : startLabel} onPress={() => start(null)} />
          </View>
        )}
      </View>
    </View>
  )
}
