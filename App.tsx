import { useState } from 'react'
import { Image, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { art } from './src/design/art'
import { color, radius, space, type } from './src/design/theme'
import { TrainerButton, TrainerPreview } from './src/ui/trainer-preview'

export default function App() {
  const [preview, setPreview] = useState(false)

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      key={preview ? 'trainer' : 'home'}
    >
      <StatusBar barStyle="light-content" />
      {preview ? (
        <TrainerPreview onBack={() => setPreview(false)} />
      ) : (
        <>
          <Image source={art.blueHour} style={styles.scene} accessible={false} />
          <View style={styles.intro}>
            <Text style={styles.brand}>Neon Alley</Text>
            <Text accessibilityRole="header" style={styles.title}>
              badDogBikes
            </Text>
          </View>
          <TrainerButton primary label="Simulated Trainer" onPress={() => setPreview(true)} />
        </>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: 540, alignSelf: 'center' },
  scene: { width: '100%', aspectRatio: 1.65, borderRadius: radius.panel },
  intro: { gap: space.xs },
  brand: { ...type.body, color: color.primary },
  title: { ...type.title, color: color.text },
})
