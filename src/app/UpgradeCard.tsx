import { useMemo } from 'react'
import {
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native'
import { color, radius, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { upgrade, type Upgrade, type UpgradeId } from '../game/upgrades'

type Props = {
  upgrade: Upgrade
  artwork: ImageSourcePropType
  copies: number
  selected: boolean
  side?: number
  narrow?: boolean
  /** The number key that picks this card, shown on web. */
  hotkey?: number
  onPress: () => void
}

export function UpgradeCard({
  upgrade,
  artwork,
  copies,
  selected,
  side = 0,
  narrow,
  hotkey,
  onPress,
}: Props) {
  const covered = narrow ? 24 : 37 // how much of a side card the next one hides
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${upgrade.name}: ${upgrade.text(copies)}`}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        selected && s.selected,
        pressed && { borderColor: color.pressed },
      ]}
    >
      <Image source={artwork} accessible={false} style={s.art} />
      {/* On the outer corner, which the next card does not cover. */}
      {hotkey !== undefined && (
        <Text style={[s.key, side > 0 ? { right: 6 } : { left: 6 }]}>{hotkey}</Text>
      )}
      <View
        style={[
          s.plate,
          { paddingLeft: side > 0 ? covered : 0, paddingRight: side < 0 ? covered : 0 },
        ]}
      >
        <Text style={[s.name, side !== 0 && { fontSize: 14 }, narrow && s.narrowName]}>
          {upgrade.name}
        </Text>
      </View>
    </Pressable>
  )
}

type HandProps = {
  offer: UpgradeId[]
  owned: readonly UpgradeId[]
  preview: UpgradeId | undefined
  choice: UpgradeId | null
  seconds: number
  onPick: (index: number) => void
}

export function UpgradeHand({ offer, owned, preview, choice, seconds, onPick }: HandProps) {
  const center = preview ? offer.indexOf(preview) : 1
  const copies = (id: UpgradeId) => 1 + owned.filter((held) => held === id).length
  const active = preview && upgrade(preview)
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
          Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy),
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) >= 28) onPick((center + (dx < 0 ? 1 : -1) + offer.length) % offer.length)
        },
      }),
    [center, offer],
  )
  return (
    <View>
      <View style={s.hand} {...swipe.panHandlers}>
        {offer.map((id, i) => {
          // Three cards turn like a wheel around the middle one. Four keep their places, so each stays in reach.
          const four = offer.length > 3
          const side = four ? i - center : ((i - center + 4) % 3) - 1
          const option = upgrade(id)
          return (
            <View
              key={id}
              style={[
                s.slot,
                {
                  left: `${four ? 50 + (i - 1.5) * 23 : 50 + side * 26}%`,
                  top: side ? 24 : 0,
                  zIndex: 10 - Math.abs(side),
                  transform: [{ rotate: `${four ? (i - 1.5) * 5 : side * 12}deg` }],
                },
                four && s.narrow,
              ]}
            >
              <UpgradeCard
                upgrade={option}
                artwork={upgradeArt[id]}
                copies={copies(id)}
                side={side}
                narrow={four}
                selected={choice === id}
                hotkey={Platform.OS === 'web' ? i + 1 : undefined}
                onPress={() => onPick(i)}
              />
            </View>
          )
        })}
      </View>
      <View style={s.note} accessibilityLiveRegion="polite">
        <Text style={s.effect}>
          {active ? active.text(copies(active.id)) : 'Tap a card to see its effect'}
        </Text>
        <Text style={s.hint}>
          {active
            ? `${active.kind.toUpperCase()} · ${choice ? 'Selected · Swipe to change' : `Tap again or wait ${seconds}s`}`
            : 'Swipe to browse'}
        </Text>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  hand: { height: 210 },
  slot: { position: 'absolute', width: 128, marginLeft: -64 },
  narrow: { width: 100, marginLeft: -50 },
  narrowName: { fontSize: 12, lineHeight: 14, letterSpacing: -0.6 },
  card: {
    borderWidth: 3,
    borderRadius: radius.control,
    padding: 3,
    borderColor: color.outline,
    backgroundColor: color.background,
  },
  selected: { borderColor: color.primary },
  key: {
    position: 'absolute',
    top: 6,
    minWidth: 18,
    textAlign: 'center',
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: color.background,
    color: color.secondary,
    fontSize: 12,
    fontWeight: '700',
  },
  art: {
    width: '100%',
    height: 116,
    borderRadius: 6,
    backgroundColor: color.raised,
    resizeMode: 'contain',
  },
  plate: {
    minHeight: 38,
    justifyContent: 'center',
    borderTopWidth: 2,
    borderColor: color.primary,
    marginTop: 3,
  },
  name: {
    fontWeight: '900',
    fontSize: 16,
    lineHeight: 18,
    letterSpacing: -0.4,
    textAlign: 'center',
    color: color.text,
  },
  note: {
    backgroundColor: color.panel,
    borderRadius: radius.control,
    padding: space.sm,
    gap: space.xs,
  },
  effect: { fontSize: 16, fontWeight: '700', textAlign: 'center', color: color.text },
  hint: { fontSize: 13, fontWeight: '700', textAlign: 'center', color: color.primary },
})
