import { useCallback, useState } from 'react'
import { Image, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { createProgression, reduceProgression, type RunOutcome } from './src/core/progression'
import { art } from './src/design/art'
import { color, radius, space, type } from './src/design/theme'
import { SimulatedRide } from './src/ui/simulated-ride'
import { TrainerButton, TrainerPreview } from './src/ui/trainer-preview'

export default function App() {
  const [ride, setRide] = useState(false)
  const [preview, setPreview] = useState(false)

  const [progression, setProgression] = useState(createProgression)
  const recordRide = useCallback((outcome: RunOutcome) => {
    setProgression((previous) => reduceProgression(previous, outcome))
  }, [])

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      {ride ? (
        <SimulatedRide
          progression={progression}
          onOutcome={recordRide}
          onBack={() => setRide(false)}
        />
      ) : (
        <ScrollView
          style={styles.screen}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          key={preview ? 'trainer' : 'home'}
        >
          {preview ? (
            <TrainerPreview onBack={() => setPreview(false)} />
          ) : (
            <>
              <View style={styles.scene}>
                <Image source={art.blueHour} style={styles.artwork} accessible={false} />
              </View>
              <View style={styles.intro}>
                <Text style={styles.brand}>Neon Alley</Text>
                <Text accessibilityRole="header" style={styles.title}>
                  badDogBikes
                </Text>
              </View>
              <TrainerButton
                primary
                label="Set up a simulated Ride"
                onPress={() => setRide(true)}
              />
              <TrainerButton label="Simulated Trainer" onPress={() => setPreview(true)} />
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: 540, alignSelf: 'center' },
  scene: { width: '100%', aspectRatio: 1.65, borderRadius: radius.panel, overflow: 'hidden' },
  artwork: { width: '100%', height: '100%' },
  intro: { gap: space.xs },
  brand: { ...type.body, color: color.primary },
  title: { ...type.title, color: color.text },
})
