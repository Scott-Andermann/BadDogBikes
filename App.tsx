import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { TitanOne_400Regular, useFonts } from '@expo-google-fonts/titan-one'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { FtpScreen } from './src/app/FtpScreen'
import { HomeScreen } from './src/app/HomeScreen'
import { RideSetupScreen } from './src/app/RideSetupScreen'
import { ConnectScreen } from './src/app/ConnectScreen'
import { clearGhosts } from './src/app/ghostStore'
import { SettingsScreen, type DemoOptions } from './src/app/SettingsScreen'
import { createTrainerRadio, watchBluetooth } from './src/ble/radio'
import { createSensors, type PairedTrainer } from './src/ble/sensors'
import { KennelScreen } from './src/app/KennelScreen'
import { RampSummaryScreen } from './src/app/RampSummaryScreen'
import { RampTestScreen } from './src/app/RampTestScreen'
import { RideScreen, type Rider } from './src/app/RideScreen'
import { RouteRideScreen, type RouteRideEnd } from './src/app/RouteRideScreen'
import { RouteSummaryScreen } from './src/app/RouteSummaryScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { RaceScreen } from './src/app/RaceScreen'
import { DraftTestScreen } from './src/app/DraftTestScreen'
import { raceCourse } from './src/app/raceCourse'
import type { RaceChoice, RacePick } from './src/app/RaceSetup'
import { RideHistoryScreen } from './src/app/RideHistoryScreen'
import { RecordsHallScreen } from './src/app/RecordsHallScreen'
import { recordRace, recordRamp, recordRoute, recordTraining, type RideEntry } from './src/app/rideHistory'
import { RaceSummaryScreen } from './src/app/RaceSummaryScreen'
import { applyRace, applyRampTest, applyRide, applyRouteRide, ftpTestDue, grantRep, newProfile, setChainGoal, setFtp, setRiderKg, type Earnings, type Profile, type RaceResult, type RampRide, type RideReport, type RideResult, type RouteReport } from './src/app/profile'
import { askBrowserToKeepStorage, loadProfile, loadRememberedTrainer, localDay, rememberTrainer, saveProfile } from './src/app/storage'
import { buildRide, type BuiltRide } from './src/app/ridePlan'
import { RaceHostProvider } from './src/race/RaceHost'
import { routeById } from './src/race/routes'
import { RiderNotice } from './src/app/RiderNotice'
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
  | { name: 'records' }
  | { name: 'history'; ride?: RideEntry }
  | { name: 'connectRamp' }
  | { name: 'ramp'; key: number; trainer: PairedTrainer | null }
  | { name: 'rampSummary'; ride: RampRide; earnings: Earnings }
  | { name: 'summary'; ride: RideResult; report: RideReport }
  | { name: 'route'; routeId: string; laps: number; timeTrial: boolean; key: number; trainer: PairedTrainer | null }
  | { name: 'routeSummary'; routeId: string; end: RouteRideEnd; report: RouteReport }

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [sensors] = useState(() => createSensors(createTrainerRadio(), { load: loadRememberedTrainer, save: rememberTrainer }, watchBluetooth))
  const [demo, setDemo] = useState<DemoOptions>({ short: true, rider: 'pads', fastRace: false })
  const pendingRideSaves = useRef(Promise.resolve())
  /** The key of the Route Ride already reported, so one Ride is only ever settled once. */
  const settledRoute = useRef<number | null>(null)

  const [fontsLoaded, fontError] = useFonts({ TitanOne_400Regular })

  useEffect(() => { loadProfile().then(setProfile); sensors.start(); askBrowserToKeepStorage() }, [])

  const update = (next: Profile) => { setProfile(next); void saveProfile(next) }
  const trackRideSave = (save: Promise<void>) => {
    pendingRideSaves.current = Promise.allSettled([pendingRideSaves.current, save]).then(() => {})
  }

  if (!profile || !(fontsLoaded || fontError)) {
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
  const startRamp = (trainer: PairedTrainer | null) => setScreen({ name: 'ramp', trainer, key: Date.now() })
  const rampTest = () => {
    const trainer = sensors.trainer()
    if (sensors.available && !trainer) setScreen({ name: 'connectRamp' })
    else startRamp(trainer)
  }
  const finishRamp = (ride: RampRide) => {
    const { profile: next, earnings } = applyRampTest(profile, ride, localDay(profile.dayOffset))
    update(next)
    trackRideSave(recordRamp(ride, earnings, profile.ftp))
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
            onRecords={() => setScreen({ name: 'records' })}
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
            onTrapSounds={(change) => update({ ...profile, ...change })}
            onBraking={(change) => update({ ...profile, ...change })}
            onVoice={(voiceCards) => update({ ...profile, voiceCards })}
            onLapTimeDisplay={(lapTimeDisplay) => update({ ...profile, lapTimeDisplay })}
            onChainGoal={(goal) => update(setChainGoal(profile, goal, localDay(profile.dayOffset)))}
            onEditFtp={() => setScreen({ name: 'ftp' })}
            settled={() => pendingRideSaves.current}
            onRestored={setProfile}
            onDemo={(change) => setDemo((current) => ({ ...current, ...change }))}
            onDemoAction={(action) => {
              if (action === 'nextDay') update({ ...profile, dayOffset: profile.dayOffset + 1 })
              if (action === 'skipDays') update({ ...profile, dayOffset: profile.dayOffset + 2 })
              if (action === 'reset') { update(newProfile()); void clearGhosts() }
              if (action === 'addRep') update(grantRep(profile, 5_000))
            }}
          />
        )
      case 'records':
        return <RecordsHallScreen profile={profile} pendingRideSaves={pendingRideSaves.current} onBack={home}
          onHistory={() => setScreen({ name: 'history' })}
          onRide={(ride) => setScreen({ name: 'history', ride })} />
      case 'history':
        return <RideHistoryScreen initialRide={screen.ride} pendingRideSaves={pendingRideSaves.current} onBack={() => setScreen({ name: 'records' })} />
      case 'kennel':
        return <KennelScreen profile={profile} onChange={update} onBack={home} />
      case 'rideSetup':
        return (
          <RideSetupScreen
            profile={profile}
            sensors={sensors}
            onBack={home}
            onDifficulty={(raceDifficulty) => update({ ...profile, raceDifficulty })}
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
                  setScreen({ name: 'route', routeId: start.routeId, laps: start.laps, timeTrial: start.timeTrial, trainer: start.trainer, key: Date.now() })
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
              trackRideSave(recordTraining(ride, report))
              setScreen({ name: 'summary', ride, report })
            }}
          />
        )
      case 'connectRace':
        return <ConnectScreen sensors={sensors} startLabel="Start Race" onBack={home} onStart={(trainer) => startRace(screen.pick, trainer)} />
      case 'race':
        if (screen.choice.draftTest) {
          return <DraftTestScreen key={screen.key} profile={profile} run={screen.choice.draftTest} trainer={screen.trainer} onDone={home} />
        }
        return (
          <RaceScreen
            key={screen.key}
            profile={profile}
            choice={screen.choice}
            pendingRideSaves={pendingRideSaves.current}
            trainer={screen.trainer}
            onDifficulty={(raceDifficulty) => update({ ...profile, raceDifficulty })}
            onTrapSounds={(change) => update({ ...profile, ...change })}
            onFinish={(race) => {
              const { profile: next, report } = applyRace(profile, race, localDay(profile.dayOffset))
              update(next)
              trackRideSave(recordRace(race, report))
              setScreen({ name: 'raceSummary', choice: screen.choice, race, report })
            }}
          />
        )
      case 'raceSummary':
        return <RaceSummaryScreen race={screen.race} report={screen.report} onKennel={() => setScreen({ name: 'kennel' })} onHome={home} onAgain={() => raceAgain(screen.choice)} />
      case 'connectRamp':
        return <ConnectScreen sensors={sensors} startLabel="Start Ramp Test" onBack={home} onStart={startRamp} />
      case 'ramp':
        return <RampTestScreen key={screen.key} profile={profile} trainer={screen.trainer} onFinish={finishRamp} />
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
            timeTrial={screen.timeTrial}
            trainer={screen.trainer}
            onTrapSounds={(change) => update({ ...profile, ...change })}
            onFinish={(end) => {
              if (settledRoute.current === screen.key) return
              settledRoute.current = screen.key
              const { profile: next, report } = applyRouteRide(profile, end.result, localDay(profile.dayOffset))
              update(next)
              trackRideSave(recordRoute(layout, end, report))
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
          <SafeAreaView style={{ flex: 1 }}>
            <SceneNotice />
            <RiderNotice />
            <View style={{ flex: 1 }}>{body}</View>
          </SafeAreaView>
        </RaceHostProvider>
      </View>
    </SafeAreaProvider>
  )
}
