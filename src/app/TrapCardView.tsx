// The Speed Trap card: one place, high on the screen near the road ahead, for the warning, the countdown, when to stop pedaling and how it went.
import { useEffect, useState } from 'react'
import { Animated, Easing, Text, useWindowDimensions, View } from 'react-native'
import { color, space } from '../design/theme'
import type { TrapTone } from './routeFormat'
import { trapAnnouncements, type TrapCard, type TrapSymbol } from './trapCard'

const toneColor: Record<TrapTone, string> = {
  info: color.warning,
  good: color.connected,
  bad: color.alarm,
}
const ink = color.onPrimary
const widest = 430
/** Where the card and its result badge end on a phone held upright. */
export const belowCard = 268
/** The panels in the top corners need this much on each side of the card to stay in view. */
const cornerPanel = 200

/** Whether the card takes the place of the panels in the top corners while it shows. */
export const useCardCoversCorners = (): boolean =>
  useWindowDimensions().width < widest + 2 * cornerPanel

/** Bars of a symbol in a box of 100: the middle, the length and the turn in degrees. */
const bars: Record<
  Exclude<TrapSymbol, 'stop'>,
  [x: number, y: number, length: number, turn: number][]
> = {
  slow: [
    [31, 34, 60, 40],
    [69, 34, 60, -40],
    [31, 68, 60, 40],
    [69, 68, 60, -40],
  ],
  check: [
    [27, 65, 48, 47],
    [62, 50, 82, -50],
  ],
  cross: [
    [50, 50, 104, 45],
    [50, 50, 104, -45],
  ],
}

function Symbol({ name, size }: { name: TrapSymbol; size: number }) {
  const unit = size / 100
  return (
    <View style={{ width: size, height: size }}>
      {name === 'stop' ? (
        <View
          style={{
            position: 'absolute',
            left: 12 * unit,
            top: 12 * unit,
            width: 76 * unit,
            height: 76 * unit,
            backgroundColor: ink,
          }}
        />
      ) : (
        bars[name].map(([x, y, length, turn], i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (x - length / 2) * unit,
              top: (y - 8) * unit,
              width: length * unit,
              height: 16 * unit,
              backgroundColor: ink,
              transform: [{ rotate: `${turn}deg` }],
            }}
          />
        ))
      )}
    </View>
  )
}

export function TrapCardView({
  card,
  reducedMotion,
}: {
  card: TrapCard | null
  reducedMotion: boolean
}) {
  const said = trapAnnouncements(card)
  return (
    <>
      {/* Each is read out when its text changes, not on every tick. */}
      <Text accessibilityLiveRegion="polite" style={unseen}>
        {said.approach}
      </Text>
      <Text accessibilityLiveRegion="polite" style={unseen}>
        {said.result}
      </Text>
      {card && <Card card={card} reducedMotion={reducedMotion} />}
    </>
  )
}

function Card({ card, reducedMotion }: { card: TrapCard; reducedMotion: boolean }) {
  const low = useWindowDimensions().height < 500
  const tint = toneColor[card.tone]
  const height = low ? 84 : 116
  const urgent = card.symbol === 'stop'
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        position: 'absolute',
        top: low ? 60 : 96,
        left: space.sm,
        right: space.sm,
        alignItems: 'center',
      }}
    >
      <Pop key={`${card.symbol}${card.big}`} still={reducedMotion}>
        <View
          style={{
            height,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingHorizontal: space.lg,
            borderRadius: 20,
            overflow: 'hidden',
            backgroundColor: tint,
          }}
        >
          {urgent && !reducedMotion && <Glow />}
          <Symbol name={card.symbol} size={low ? 44 : 58} />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.2}
              style={{
                color: ink,
                fontSize: 17,
                lineHeight: 21,
                fontWeight: '800',
                fontVariant: ['tabular-nums'],
              }}
            >
              {card.small}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1}
              style={{
                color: ink,
                fontSize: card.big.length > 10 ? 32 : 40,
                lineHeight: 46,
                fontWeight: '900',
                letterSpacing: -1,
                fontVariant: ['tabular-nums'],
              }}
            >
              {card.big}
            </Text>
          </View>
          {card.count !== null && (
            <Text
              maxFontSizeMultiplier={1}
              style={{
                color: ink,
                minWidth: 62,
                textAlign: 'center',
                fontSize: low ? 68 : 96,
                lineHeight: low ? 76 : 106,
                fontWeight: '900',
                letterSpacing: -4,
                fontVariant: ['tabular-nums'],
              }}
            >
              {card.count}
            </Text>
          )}
        </View>
      </Pop>
      {card.result && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.sm,
            marginTop: 6,
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 12,
            backgroundColor: card.result.cleared ? color.connected : color.alarm,
          }}
        >
          <Symbol name={card.result.cleared ? 'check' : 'cross'} size={20} />
          <Text maxFontSizeMultiplier={1.2} style={{ color: ink, fontSize: 20, fontWeight: '900' }}>
            {card.result.text}
          </Text>
        </View>
      )}
    </View>
  )
}

/** Grows into place once. Give it a new key to play it again. */
function Pop({ still, children }: { still: boolean; children: React.ReactNode }) {
  const [scale] = useState(() => new Animated.Value(still ? 1 : 0.86))
  useEffect(() => {
    if (still) {
      scale.setValue(1)
      return
    }
    const growing = Animated.timing(scale, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    })
    growing.start()
    return () => growing.stop()
  }, [still])
  return (
    <Animated.View style={{ width: '100%', maxWidth: widest, transform: [{ scale }] }}>
      {children}
    </Animated.View>
  )
}

/** A slow swell of light, once a second: far below the three flashes a second that can trigger seizures. */
function Glow() {
  const [opacity] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const swell = (toValue: number) =>
      Animated.timing(opacity, {
        toValue,
        duration: 500,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    const glowing = Animated.loop(Animated.sequence([swell(0.25), swell(0)]))
    glowing.start()
    return () => glowing.stop()
  }, [])
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: color.text,
        opacity,
      }}
    />
  )
}

const unseen = { position: 'absolute', width: 1, height: 1, opacity: 0 } as const
