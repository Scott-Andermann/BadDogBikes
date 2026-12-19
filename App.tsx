import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { TitanOne_400Regular, useFonts } from '@expo-google-fonts/titan-one'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { HomeScreen } from './src/app/HomeScreen'
import { KennelScreen } from './src/app/KennelScreen'
import { RideScreen } from './src/app/RideScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { applyRide, grantRep, newProfile, type Profile, type RideReport, type RideResult } from './src/app/profile'
import { loadProfile, localDay, saveProfile } from './src/app/storage'
import type { RideLength, RideType } from './src/app/ridePlan'
import type { Slot } from './src/progression/catalog'
import { RaceHostProvider } from './src/race/RaceHost'

type Screen =
  | { name: 'home' }
  | { name: 'kennel'; slot: Slot }
  | { name: 'ride'; type: RideType; length: RideLength; key: number }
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

  const body = (() => {
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            profile={profile}
            onStart={(type, length) => setScreen({ name: 'ride', type, length, key: Date.now() })}
            onKennel={(slot) => setScreen({ name: 'kennel', slot })}
            onChange={update}
            onDemo={(action) => {
              if (action === 'nextDay') update({ ...profile, dayOffset: profile.dayOffset + 1 })
              if (action === 'skipDays') update({ ...profile, dayOffset: profile.dayOffset + 2 })
              if (action === 'reset') update(newProfile())
              if (action === 'addRep') update(grantRep(profile, 5_000))
            }}
          />
        )
      case 'kennel':
        return <KennelScreen profile={profile} startSlot={screen.slot} onChange={update} onBack={() => setScreen({ name: 'home' })} />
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
      case 'summary':
        return <SummaryScreen ride={screen.ride} report={screen.report} onKennel={() => setScreen({ name: 'kennel', slot: 'dog' })} onHome={() => setScreen({ name: 'home' })} />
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
