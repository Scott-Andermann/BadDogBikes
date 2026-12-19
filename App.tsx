import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { TitanOne_400Regular, useFonts } from '@expo-google-fonts/titan-one'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { FtpScreen } from './src/app/FtpScreen'
import { HomeScreen } from './src/app/HomeScreen'
import { KennelScreen } from './src/app/KennelScreen'
import { RampSummaryScreen } from './src/app/RampSummaryScreen'
import { RampTestScreen } from './src/app/RampTestScreen'
import { RideScreen } from './src/app/RideScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { applyRampTest, applyRide, grantRep, newProfile, setFtp, type Earnings, type Profile, type RampRide, type RideReport, type RideResult } from './src/app/profile'
import { loadProfile, localDay, saveProfile } from './src/app/storage'
import type { RideLength, RideType } from './src/app/ridePlan'
import type { Slot } from './src/progression/catalog'
import { RaceHostProvider } from './src/race/RaceHost'

type Screen =
  | { name: 'home' }
  | { name: 'kennel'; slot: Slot }
  | { name: 'ride'; type: RideType; length: RideLength; key: number }
  | { name: 'ftp' }
  | { name: 'ramp'; key: number }
  | { name: 'rampSummary'; ride: RampRide; earnings: Earnings }
  | { name: 'summary'; ride: RideResult; report: RideReport }

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  const [fontsLoaded, fontError] = useFonts({ TitanOne_400Regular })

  useEffect(() => { loadProfile().then(setProfile) }, [])

  const update = (next: Profile) => { setProfile(next); void saveProfile(next) }

  if (!profile || !(fontsLoaded || fontError)) {
    return <View style={{ flex: 1, backgroundColor: color.background, justifyContent: 'center' }}><ActivityIndicator color={color.primary} /></View>
  }

  const home = () => setScreen({ name: 'home' })
  const rampTest = () => setScreen({ name: 'ramp', key: Date.now() })
  const finishRamp = (ride: RampRide) => {
    const { profile: next, earnings } = applyRampTest(profile, ride, localDay(profile.dayOffset))
    update(next)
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
            onStart={(type, length) => setScreen({ name: 'ride', type, length, key: Date.now() })}
            onKennel={(slot) => setScreen({ name: 'kennel', slot })}
            onChange={update}
            onRampTest={rampTest}
            onEditFtp={() => setScreen({ name: 'ftp' })}
            onDemo={(action) => {
              if (action === 'nextDay') update({ ...profile, dayOffset: profile.dayOffset + 1 })
              if (action === 'skipDays') update({ ...profile, dayOffset: profile.dayOffset + 2 })
              if (action === 'reset') update(newProfile())
              if (action === 'addRep') update(grantRep(profile, 5_000))
            }}
          />
        )
      case 'kennel':
        return <KennelScreen profile={profile} startSlot={screen.slot} onChange={update} onBack={home} />
      case 'ride':
        return (
          <RideScreen
            key={screen.key}
            profile={profile}
            type={screen.type}
            length={screen.length}
            onFinish={(ride) => {
              const { profile: next, report } = applyRide(profile, ride, localDay(profile.dayOffset))
              update(next)
              setScreen({ name: 'summary', ride, report })
            }}
          />
        )
      case 'ramp':
        return <RampTestScreen key={screen.key} profile={profile} onFinish={finishRamp} />
      case 'rampSummary':
        return (
          <RampSummaryScreen ride={screen.ride} earnings={screen.earnings} currentFtp={profile.ftp}
            onAccept={(ftp) => { update(setFtp(profile, ftp, 'tested')); home() }} onKeep={home} />
        )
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
          <SafeAreaView style={{ flex: 1 }}>{body}</SafeAreaView>
        </RaceHostProvider>
      </View>
    </SafeAreaProvider>
  )
}
