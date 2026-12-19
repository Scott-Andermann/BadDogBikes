import { Image, Text, View } from 'react-native'
import { art } from '../design/art'
import { color } from '../design/theme'

/** The original flat race strip: the fallback whenever Unity is unavailable. */
export function RaceStrip2D({ width, dog, rival, rivalTint, boosted }: {
  width: number
  /** Positions in race units since the Challenge began; rival null outside Challenges. */
  dog: number
  rival: number | null
  rivalTint: string
  boosted: boolean
}) {
  const span = Math.max(1, Math.max(dog, rival ?? 0) * 1.25, 60)
  const x = (d: number) => Math.min(width - 70, (d / span) * (width - 70))
  return (
    <View style={{ flex: 1, backgroundColor: '#120A1C', justifyContent: 'center' }}>
      <Image source={art.blueHour} style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.5 }} resizeMode="cover" />
      {rival !== null && <Image source={art.rider} style={{ position: 'absolute', left: x(rival), top: 8, width: 62, height: 62, tintColor: rivalTint, opacity: 0.85 }} />}
      <Image source={art.rider} style={{ position: 'absolute', left: rival === null ? (width - 66) / 2 : x(dog), bottom: 8, width: 66, height: 66 }} />
      {boosted && <Text style={{ position: 'absolute', left: Math.max(0, x(dog) - 26), bottom: 26, color: color.primary, fontWeight: '900', fontSize: 20 }}>≫</Text>}
    </View>
  )
}
