import { Image, Text, View } from 'react-native'
import { art } from '../design/art'
import { color } from '../design/theme'
import { drafting } from '../racing/physics'
import { roadGap } from '../racing/raceFiles'

export type Strip = {
  /** Positions along the race, in any one unit. */
  dog: number
  lateral?: number
  lapMeters?: number
  rivals: { at: number; tint: string; lateral?: number }[]
  boosted: boolean
  /** Keep the Dog in the middle and show this far either side. Without it, the strip grows with the race. */
  window?: number
  finishLeadMeters?: number
}

const defaultSize = 64

/** The flat race strip: the fallback whenever Unity is unavailable. */
export function RaceStrip2D({
  width,
  dog,
  lateral,
  lapMeters,
  rivals,
  boosted,
  window,
  finishLeadMeters,
}: Strip & { width: number }) {
  const size =
    lateral !== undefined && window
      ? Math.min(defaultSize, ((width - 6) * drafting.wheel) / (2 * window + drafting.wheel))
      : defaultSize
  const room = width - size - 6
  const span = Math.max(60, ...[dog, ...rivals.map((r) => r.at)].map((d) => d * 1.25))
  const hasFinish = finishLeadMeters !== undefined
  const dogLeft = width * 0.28 - size / 2
  const gap = (d: number) => roadGap(dog, d, lateral === undefined ? undefined : lapMeters)
  const x = (d: number) => {
    const left = hasFinish
      ? dogLeft + (d - dog) * 8
      : window
        ? (gap(d) / window + 1) * (room / 2)
        : (d / span) * room
    return Math.max(0, Math.min(room, left))
  }
  // Everyone rides on the waterfront road, the Dog nearest. A big field rides closer together, to stay on it.
  const spacing = Math.min(4, 12 / Math.max(1, rivals.length))
  const lane = (i: number, offset?: number) =>
    offset === undefined
      ? (`${62 - (rivals.length - i) * spacing}%` as const)
      : (`${55 + offset * 4}%` as const)
  return (
    <View style={{ flex: 1, backgroundColor: '#120A1C', justifyContent: 'center' }}>
      <Image
        source={art.blueHour}
        style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.5 }}
        resizeMode="cover"
      />
      {hasFinish && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: x(dog) + size / 2 - 7 + width * 0.6 * Math.min(1, finishLeadMeters / 55),
            top: '50%',
            bottom: '18%',
            flexDirection: 'row',
          }}
        >
          {[0, 1].map((column) => (
            <View key={column} style={{ width: 7 }}>
              {Array.from({ length: 12 }, (_, row) => (
                <View
                  key={row}
                  style={{ flex: 1, backgroundColor: (row + column) % 2 ? color.text : '#180F24' }}
                />
              ))}
            </View>
          ))}
        </View>
      )}
      {rivals.map((r, i) => (
        <Image
          key={i}
          source={art.rider}
          style={{
            position: 'absolute',
            left: x(r.at),
            top: lane(i, r.lateral),
            width: size,
            height: size,
            tintColor: r.tint,
            opacity: 0.85,
          }}
        />
      ))}
      <Image
        source={art.rider}
        style={{
          position: 'absolute',
          left: rivals.length === 0 ? room / 2 : x(dog),
          top: lane(rivals.length, lateral),
          width: size,
          height: size,
        }}
      />
      {boosted && (
        <Text
          style={{
            position: 'absolute',
            left: Math.max(0, x(dog) - 26),
            top: lane(rivals.length, lateral),
            color: color.primary,
            fontWeight: '900',
            fontSize: 20,
          }}
        >
          ≫
        </Text>
      )}
    </View>
  )
}
