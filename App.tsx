import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'
import { TitanOne_400Regular, useFonts } from '@expo-google-fonts/titan-one'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { FtpScreen } from './src/app/FtpScreen'
import { HomeScreen } from './src/app/HomeScreen'
import { RideSetupScreen } from './src/app/RideSetupScreen'
import { ConnectScreen } from './src/app/ConnectScreen'
import { SettingsScreen, type DemoOptions } from './src/app/SettingsScreen'
import { createTrainerRadio } from './src/ble/radio'
import { createSensors, type PairedTrainer } from './src/ble/sensors'
import { KennelScreen } from './src/app/KennelScreen'
import { RampSummaryScreen } from './src/app/RampSummaryScreen'
import { RampTestScreen } from './src/app/RampTestScreen'
import { RideScreen, type Rider } from './src/app/RideScreen'
import { RouteRideScreen, type RouteRideEnd } from './src/app/RouteRideScreen'
import { RouteSummaryScreen } from './src/app/RouteSummaryScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { RaceScreen } from './src/app/RaceScreen'
import { raceCourse } from './src/app/raceCourse'
import type { RaceChoice, RacePick } from './src/app/RaceSetup'
import { RideHistoryScreen } from './src/app/RideHistoryScreen'
import { recordRace, recordRamp, recordRoute, recordTraining } from './src/app/rideHistory'
import { RaceSummaryScreen } from './src/app/RaceSummaryScreen'
import { applyRace, applyRampTest, applyRide, applyRouteRide, ftpTestDue, grantRep, newProfile, setChainGoal, setFtp, setRiderKg, type Earnings, type Profile, type RaceResult, type RampRide, type RideReport, type RideResult, type RouteReport } from './src/app/profile'
import { loadProfile, loadRememberedTrainer, localDay, rememberTrainer, saveProfile } from './src/app/storage'
import { buildRide, type BuiltRide } from './src/app/ridePlan'
import { IntroFilm } from './src/intro/IntroFilm'
import { RaceHostProvider } from './src/race/RaceHost'
import { routeById } from './src/race/routes'
import { SceneNotice } from './src/race/SceneNotice'

type Screen =
  | { name: 'home' }
  | { name: 'kennel' }
  | { name: 'settings' }
  | { name: 'rideSetup' }
  | { name: 'connectRace'; pick: RacePick }
  | { name: 'race'; choice: RaceChoice; key: number; trainer: PairedTrainer | null }
  | { name: 'raceSummary'; choice: RaceChoice; race: RaceResult; report: Earnings }
  | { name: 'ride'; ride: BuiltRide; key: number; rider: Rider | PairedTrainer }
  | { name: 'ftp' }
  | { name: 'history' }
  | { name: 'ramp'; key: number }
  | { name: 'rampSummary'; ride: RampRide; earnings: Earnings }
  | { name: 'summary'; ride: RideResult; report: RideReport }
  | { name: 'route'; routeId: string; laps: number; key: number }
  | { name: 'routeSummary'; routeId: string; end: RouteRideEnd; report: RouteReport }

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [sensors] = useState(() => createSensors(createTrainerRadio(), { load: loadRememberedTrainer, save: rememberTrainer }))
  const [demo, setDemo] = useState<DemoOptions>({ short: true, rider: 'pads', fastRace: false })
  /** The launch film covers the time the 3D scene needs. The web demo starts without it. */
  const [intro, setIntro] = useState(Platform.OS !== 'web')
  /** The key of the Route Ride already reported, so one Ride is only ever settled once. */
  const settledRoute = useRef<number | null>(null)

  const [fontsLoaded, fontError] = useFonts({ TitanOne_400Regular })

  useEffect(() => { loadProfile().then(setProfile); sensors.start() }, [])

  const update = (next: Profile) => { setProfile(next); void saveProfile(next) }

  if (!profile || !(fontsLoaded || fontError)) {
    // Splash and film are both this coral, so the launch stays one color until the film moves.
    if (intro) return <View style={{ flex: 1, backgroundColor: color.primary }} />
    return <View style={{ flex: 1, backgroundColor: color.background, justifyContent: 'center' }}><ActivityIndicator color={color.primary} /></View>
  }

  /** Without a trainer, a Race rides on the demo's pads. */
  const startRace = (pick: RacePick, trainer: PairedTrainer | null) => {
    const clock = !trainer && demo.fastRace && !raceCourse(pick.track).route ? 3 : 1 // Braking points need real time.
    setScreen({ name: 'race', choice: { ...pick, voice: profile.voiceCards, clock, onTrainer: trainer !== null }, trainer, key: Date.now() })
  }
  const raceAgain = (choice: RaceChoice) => {
    const trainer = sensors.trainer()
    if (choice.onTrainer && !trainer) setScreen({ name: 'connectRace', pick: choice })
    else startRace(choice, trainer)
  }
  const home = () => setScreen({ name: 'home' })
  const settings = () => setScreen({ name: 'settings' })
  const rampTest = () => setScreen({ name: 'ramp', key: Date.now() })
  const finishRamp = (ride: RampRide) => {
    const { profile: next, earnings } = applyRampTest(profile, ride, localDay(profile.dayOffset))
    update(next)
    void recordRamp(ride, earnings, profile.ftp)
    setScreen({ name: 'rampSummary', ride, earnings })
  }

  const body = (() => {
    const firstLaunch = profile.ftpSource === null
    if (firstLaunch || screen.name === 'ftp') {
      return (
        <FtpScreen
          key={firstLaunch ? 'first' : 'edit'}
          current={firstLaunch ? null : profile.ftp}
          onSave={(ftp, source, test, kg) => {
            const next = setFtp(profile, ftp, source)
            update(kg === undefined ? next : setRiderKg(next, kg))
            if (test) rampTest()
            else if (firstLaunch) home()
            else settings()
          }}
          onCancel={firstLaunch ? undefined : settings}
        />
      )
    }
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            profile={profile}
            sensors={sensors}
            onRide={() => setScreen({ name: 'rideSetup' })}
            onGarage={() => setScreen({ name: 'kennel' })}
            onRampTest={rampTest}
            onSettings={settings}
            onHistory={() => setScreen({ name: 'history' })}
          />
        )
      case 'settings':
        return (
          <SettingsScreen
            profile={profile}
            sensors={sensors}
            demo={demo}
            onBack={home}
            onWeight={(kg) => update(setRiderKg(profile, kg))}
            onVoice={(voiceCards) => update({ ...profile, voiceCards })}
            onChainGoal={(goal) => update(setChainGoal(profile, goal, localDay(profile.dayOffset)))}
            onEditFtp={() => setScreen({ name: 'ftp' })}
            onDemo={(change) => setDemo((current) => ({ ...current, ...change }))}
            onDemoAction={(action) => {
              if (action === 'nextDay') update({ ...profile, dayOffset: profile.dayOffset + 1 })
              if (action === 'skipDays') update({ ...profile, dayOffset: profile.dayOffset + 2 })
              if (action === 'reset') update(newProfile())
              if (action === 'addRep') update(grantRep(profile, 5_000))
            }}
          />
        )
      case 'history':
        return <RideHistoryScreen onBack={home} />
      case 'kennel':
        return <KennelScreen profile={profile} onChange={update} onBack={home} />
      case 'rideSetup':
        return (
          <RideSetupScreen
            profile={profile}
            sensors={sensors}
            onBack={home}
            onStart={(start) => {
              switch (start.mode) {
                case 'ftp':
                  rampTest()
                  break
                case 'training': {
                  const { type, minutes, trainer } = start
                  const ride = buildRide({ type, minutes, depth: profile.depths[type], ftp: profile.ftp, seed: profile.rideCount, demo: !trainer && demo.short })
                  setScreen({ name: 'ride', ride, rider: trainer ?? demo.rider, key: Date.now() })
                  break
                }
                case 'race':
                  startRace(start.pick, start.trainer)
                  break
                case 'route':
                  setScreen({ name: 'route', routeId: start.routeId, laps: start.laps, key: Date.now() })
                  break
              }
            }}
          />
        )
      case 'ride':
        return (
          <RideScreen
            key={screen.key}
            profile={profile}
            ride={screen.ride}
            rider={screen.rider}
            onFinish={(ride) => {
              const { profile: next, report } = applyRide(profile, ride, localDay(profile.dayOffset))
              update(next)
              void recordTraining(ride, report)
              setScreen({ name: 'summary', ride, report })
            }}
          />
        )
      case 'connectRace':
        return <ConnectScreen sensors={sensors} startLabel="Start Race" onBack={home} onStart={(trainer) => startRace(screen.pick, trainer)} />
      case 'race':
        return (
          <RaceScreen
            key={screen.key}
            profile={profile}
            choice={screen.choice}
            trainer={screen.trainer}
            onFinish={(race) => {
              const { profile: next, report } = applyRace(profile, race, localDay(profile.dayOffset))
              update(next)
              void recordRace(race, report)
              setScreen({ name: 'raceSummary', choice: screen.choice, race, report })
            }}
          />
        )
      case 'raceSummary':
        return <RaceSummaryScreen race={screen.race} report={screen.report} onKennel={() => setScreen({ name: 'kennel' })} onHome={home} onAgain={() => raceAgain(screen.choice)} />
      case 'ramp':
        return <RampTestScreen key={screen.key} profile={profile} onFinish={finishRamp} />
      case 'rampSummary':
        return (
          <RampSummaryScreen ride={screen.ride} earnings={screen.earnings} currentFtp={profile.ftp}
            onAccept={(ftp) => { update(setFtp(profile, ftp, 'tested')); home() }} onKeep={home} />
        )
      case 'route': {
        const layout = routeById(screen.routeId)
        if (!layout) return null
        return (
          <RouteRideScreen
            key={screen.key}
            profile={profile}
            layout={layout}
            laps={screen.laps}
            onFinish={(end) => {
              if (settledRoute.current === screen.key) return
              settledRoute.current = screen.key
              const { profile: next, report } = applyRouteRide(profile, end.result, localDay(profile.dayOffset))
              update(next)
              void recordRoute(layout, end, report)
              setScreen({ name: 'routeSummary', routeId: screen.routeId, end, report })
            }}
          />
        )
      }
      case 'routeSummary': {
        const layout = routeById(screen.routeId)
        if (!layout) return null
        return <RouteSummaryScreen layout={layout} end={screen.end} report={screen.report} onKennel={() => setScreen({ name: 'kennel' })} onHome={home} />
      }
      case 'summary':
        return <SummaryScreen ride={screen.ride} report={screen.report} testDue={ftpTestDue(profile)} onRampTest={rampTest} onKennel={() => setScreen({ name: 'kennel' })} onHome={home} />
    }
  })()

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* The race's Unity layer sits behind the screens; the race view leaves a transparent window onto it. */}
      <View style={{ flex: 1, backgroundColor: color.background }}>
        <RaceHostProvider>
          <SafeAreaView style={{ flex: 1 }} importantForAccessibility={intro ? 'no-hide-descendants' : 'auto'}>
            <SceneNotice />
            <View style={{ flex: 1 }}>{body}</View>
          </SafeAreaView>
          {/* A first launch opens on the FTP question, which has no 3D to wait for. */}
          {intro && <IntroFilm waitForScene={profile.ftpSource !== null} onDone={() => setIntro(false)} />}
        </RaceHostProvider>
      </View>
    </SafeAreaProvider>
  )
}
