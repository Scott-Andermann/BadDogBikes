import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { TitanOne_400Regular, useFonts } from '@expo-google-fonts/titan-one'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { FtpScreen } from './src/app/FtpScreen'
import { HomeScreen } from './src/app/HomeScreen'
import { RideSetupScreen } from './src/app/RideSetupScreen'
import { PairingScreen, type PairedTrainer } from './src/app/PairingScreen'
import { KennelScreen } from './src/app/KennelScreen'
import { RampSummaryScreen } from './src/app/RampSummaryScreen'
import { RampTestScreen } from './src/app/RampTestScreen'
import { RideScreen, type Rider } from './src/app/RideScreen'
import { RouteRideScreen, type RouteRideEnd } from './src/app/RouteRideScreen'
import { RouteSummaryScreen } from './src/app/RouteSummaryScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { RaceScreen } from './src/app/RaceScreen'
import type { RaceChoice } from './src/app/RaceSetup'
import { RideHistoryScreen } from './src/app/RideHistoryScreen'
import { recordRace, recordRamp, recordRoute, recordTraining } from './src/app/rideHistory'
import { RaceSummaryScreen } from './src/app/RaceSummaryScreen'
import { applyRace, applyRampTest, applyRide, applyRouteRide, equip, grantRep, newProfile, setFtp, setRiderKg, type Earnings, type Profile, type RaceResult, type RampRide, type RideReport, type RideResult, type RouteReport } from './src/app/profile'
import { loadProfile, localDay, saveProfile } from './src/app/storage'
import type { BuiltRide } from './src/app/ridePlan'
import type { Slot } from './src/progression/catalog'
import { RaceHostProvider } from './src/race/RaceHost'
import { routeById } from './src/race/routes'
import { SceneNotice } from './src/race/SceneNotice'

type Screen =
  | { name: 'home' }
  | { name: 'kennel'; slot: Slot }
  | { name: 'rideSetup' }
  | { name: 'pairRace'; choice: RaceChoice }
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
  /** The key of the Route Ride already reported, so one Ride is only ever settled once. */
  const settledRoute = useRef<number | null>(null)

  const [fontsLoaded, fontError] = useFonts({ TitanOne_400Regular })

  useEffect(() => { loadProfile().then(setProfile) }, [])

  const update = (next: Profile) => { setProfile(next); void saveProfile(next) }

  if (!profile || !(fontsLoaded || fontError)) {
    return <View style={{ flex: 1, backgroundColor: color.background, justifyContent: 'center' }}><ActivityIndicator color={color.primary} /></View>
  }

  /** A Race on a trainer goes through pairing first, which reconnects the last one by itself. */
  const startRace = (choice: RaceChoice) =>
    setScreen(choice.onTrainer ? { name: 'pairRace', choice } : { name: 'race', choice, key: Date.now(), trainer: null })
  const home = () => setScreen({ name: 'home' })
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
          onSave={(ftp, source, test) => { update(setFtp(profile, ftp, source)); if (test) rampTest(); else home() }}
          onCancel={firstLaunch ? undefined : home}
        />
      )
    }
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            profile={profile}
            onRide={() => setScreen({ name: 'rideSetup' })}
            onKennel={(slot) => setScreen({ name: 'kennel', slot })}
            onRampTest={rampTest}
            onEditFtp={() => setScreen({ name: 'ftp' })}
            onHistory={() => setScreen({ name: 'history' })}
            onDemo={(action) => {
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
        return <KennelScreen profile={profile} startSlot={screen.slot} onChange={update} onBack={home} />
      case 'rideSetup':
        return (
          <RideSetupScreen
            profile={profile}
            onBack={home}
            onWeight={(kg) => update(setRiderKg(profile, kg))}
            onStart={(start, dogId) => {
              if (dogId !== profile.rig.dog) update(equip(profile, 'dog', dogId))
              const key = Date.now()
              switch (start.mode) {
                case 'training':
                  setScreen({ name: 'ride', ride: start.ride, rider: start.rider, key })
                  break
                case 'race':
                  setScreen({ name: 'race', choice: start.choice, trainer: start.trainer, key })
                  break
                case 'route':
                  setScreen({ name: 'route', routeId: start.routeId, laps: start.laps, key })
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
      case 'pairRace':
        return <PairingScreen startLabel="Start Race" onBack={home} onStart={(trainer) => setScreen({ name: 'race', choice: screen.choice, trainer, key: Date.now() })} />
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
        return <RaceSummaryScreen race={screen.race} report={screen.report} onKennel={() => setScreen({ name: 'kennel', slot: 'dog' })} onHome={home} onAgain={() => startRace(screen.choice)} />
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
        return <RouteSummaryScreen layout={layout} end={screen.end} report={screen.report} onKennel={() => setScreen({ name: 'kennel', slot: 'dog' })} onHome={home} />
      }
      case 'summary':
        return <SummaryScreen ride={screen.ride} report={screen.report} onKennel={() => setScreen({ name: 'kennel', slot: 'dog' })} onHome={home} />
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
            <View style={{ flex: 1 }}>{body}</View>
          </SafeAreaView>
        </RaceHostProvider>
      </View>
    </SafeAreaProvider>
  )
}
