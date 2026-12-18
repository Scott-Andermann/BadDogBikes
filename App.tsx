import { StyleSheet, Text, View } from 'react-native'
import { color, type as typeScale } from './src/design/theme'

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>badDogBikes</Text>
      <Text style={styles.subtitle}>Neon Alley</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: color.text,
    fontSize: typeScale.title.fontSize,
    fontWeight: typeScale.title.fontWeight,
  },
  subtitle: {
    color: color.secondary,
    fontSize: typeScale.heading.fontSize,
    fontWeight: typeScale.heading.fontWeight,
    marginTop: 8,
  },
})
