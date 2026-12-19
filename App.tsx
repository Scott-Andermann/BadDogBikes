import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { color } from './src/design/theme'
import { HomeScreen } from './src/app/HomeScreen'
import { KennelScreen } from './src/app/KennelScreen'
import { RideScreen } from './src/app/RideScreen'
import { RouteRideScreen, type RouteRideEnd } from './src/app/RouteRideScreen'
import { RouteSummaryScreen } from './src/app/RouteSummaryScreen'
import { SummaryScreen } from './src/app/SummaryScreen'
import { applyRide, applyRouteRide, grantRep, newProfile, setRiderKg, type Profile, type RideReport, type RideResult, type RouteReport } from './src/app/profile'
import { loadProfile, localDay, saveProfile } from './src/app/storage'
import type { RideLength, RideType } from './src/app/ridePlan'
import { RaceHostProvider } from './src/race/RaceHost'
import { routeById } from './src/race/routes'

type Screen =
  | { name: 'home' }
  | { name: 'kennel' }
  | { name: 'ride'; type: RideType; length: RideLength; key: number }
  | { name: 'summary'; ride: RideResult; report: RideReport }
  | { name: 'route'; routeId: string; key: number }
  | { name: 'routeSummary'; routeId: string; end: RouteRideEnd; report: RouteReport }

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  /** The key of the Route Ride already reported, so one Ride is only ever settled once. */
  const settledRoute = useRef<number | null>(null)

  useEffect(() => { loadProfile().then(setProfile) }, [])

  const update = (next: Profile) => { setProfile(next); void saveProfile(next) }

  if (!profile) {
    return <View style={{ flex: 1, backgroundColor: color.background, justifyContent: 'center' }}><ActivityIndicator color={color.primary} /></View>
  }

  const body = (() => {
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            profile={profile}
            onStart={(type, length) => setScreen({ name: 'ride', type, length, key: Date.now() })}
            onKennel={() => setScreen({ name: 'kennel' })}
            onRoute={(routeId) => { if (routeById(routeId)) setScreen({ name: 'route', routeId, key: Date.now() }) }}
            onWeight={(kg) => update(setRiderKg(profile, kg))}
            onDemo={(action) => {
              if (action === 'nextDay') update({ ...profile, dayOffset: profile.dayOffset + 1 })
              if (action === 'skipDays') update({ ...profile, dayOffset: profile.dayOffset + 2 })
              if (action === 'reset') update(newProfile())
              if (action === 'addRep') update(grantRep(profile, 5_000))
            }}
          />
        )
      case 'kennel':
        return <KennelScreen profile={profile} onChange={update} onBack={() => setScreen({ name: 'home' })} />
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
      case 'route': {
        const layout = routeById(screen.routeId)
        if (!layout) return null
        return (
          <RouteRideScreen
            key={screen.key}
            profile={profile}
            layout={layout}
            onFinish={(end) => {
              if (settledRoute.current === screen.key) return
              settledRoute.current = screen.key
              const { profile: next, report } = applyRouteRide(profile, end.result, localDay(profile.dayOffset))
              update(next)
              setScreen({ name: 'routeSummary', routeId: screen.routeId, end, report })
            }}
          />
        )
      }
      case 'routeSummary': {
        const layout = routeById(screen.routeId)
        if (!layout) return null
        return <RouteSummaryScreen layout={layout} end={screen.end} report={screen.report} onKennel={() => setScreen({ name: 'kennel' })} onHome={() => setScreen({ name: 'home' })} />
      }
      case 'summary':
        return <SummaryScreen ride={screen.ride} report={screen.report} onKennel={() => setScreen({ name: 'kennel' })} onHome={() => setScreen({ name: 'home' })} />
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
