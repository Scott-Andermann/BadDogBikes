import { Image, Text, View } from 'react-native'
import { art } from '../design/art'
import { color } from '../design/theme'

export type Strip = {
  /** Positions along the race, in any one unit. */
  dog: number
  rivals: { at: number; tint: string }[]
  boosted: boolean
  /** Keep the Dog in the middle and show this far either side. Without it, the strip grows with the race. */
  window?: number
}

const size = 64

/** The flat race strip: the fallback whenever Unity is unavailable. */
export function RaceStrip2D({ width, dog, rivals, boosted, window }: Strip & { width: number }) {
  const room = width - size - 6
  const span = Math.max(60, ...[dog, ...rivals.map((r) => r.at)].map((d) => d * 1.25))
  const x = (d: number) => Math.max(0, Math.min(room, window ? ((d - dog) / window + 1) * (room / 2) : (d / span) * room))
  // Everyone rides on the waterfront road, the Dog nearest.
  const lane = (i: number) => `${62 - (rivals.length - i) * 4}%` as const
  return (
    <View style={{ flex: 1, backgroundColor: '#120A1C', justifyContent: 'center' }}>
      <Image source={art.blueHour} style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.5 }} resizeMode="cover" />
      {rivals.map((r, i) => <Image key={i} source={art.rider} style={{ position: 'absolute', left: x(r.at), top: lane(i), width: size, height: size, tintColor: r.tint, opacity: 0.85 }} />)}
      <Image source={art.rider} style={{ position: 'absolute', left: rivals.length === 0 ? room / 2 : x(dog), top: lane(rivals.length), width: size, height: size }} />
      {boosted && <Text style={{ position: 'absolute', left: Math.max(0, x(dog) - 26), top: lane(rivals.length), color: color.primary, fontWeight: '900', fontSize: 20 }}>≫</Text>}
    </View>
  )
}
