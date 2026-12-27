import { useState } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { icons } from '../design/art'
import { color, displayFont, radius, space, touch } from '../design/theme'
import { RigStage } from '../kennel/RigStage'
import { catalog, item, statNames, type Item, type Slot } from '../progression/catalog'
import { unlockRank } from '../progression/club'
import { describeEffect, rigStats, type Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import { equip, pickOffer, type Offer, type Profile } from './profile'
import {
  Button,
  H,
  IconRow,
  ItemPicture,
  P,
  s,
  slotLabel,
  StatBars,
  StatChips,
  statTint,
} from './ui'

const slots: Slot[] = ['dog', 'move', 'bike', 'head', 'neck', 'trail']

/** Owned items first, then what is still to come in the order it unlocks. */
const shelf = (slot: Slot, owned: readonly string[]): Item[] =>
  catalog
    .filter((i) => i.slot === slot)
    .sort((a, b) => Number(owned.includes(b.id)) - Number(owned.includes(a.id)) || a.tier - b.tier)

export function KennelScreen({
  profile,
  onChange,
  onBack,
}: {
  profile: Profile
  onChange: (p: Profile) => void
  onBack: () => void
}) {
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const offer = profile.pendingOffers[0]
  const [slot, setSlot] = useState<Slot>('dog')
  /** A prize from the current Offer being tried on. */
  const [trying, setTrying] = useState<string | null>(offer?.itemIds[0] ?? null)
  /** The Rig before the last change, so the stat bars can show the difference. */
  const [before, setBefore] = useState<Rig | null>(null)

  const tryItem = trying && offer?.itemIds.includes(trying) ? item(trying) : null
  const shownRig: Rig = tryItem ? { ...profile.rig, [tryItem.slot]: tryItem.id } : profile.rig
  const shownSlot = tryItem?.slot ?? slot
  const shownId = shownRig[shownSlot]
  const shown = shownId ? item(shownId) : null
  const stats = rigStats(shownRig)
  const compare = tryItem ? profile.rig : before

  const wear = (id: string | null) => {
    setTrying(null)
    if (profile.rig[slot] === id) return
    setBefore(profile.rig)
    onChange(equip(profile, slot, id))
  }
  const changeSlot = (next: Slot) => {
    setSlot(next)
    setTrying(null)
    setBefore(null)
  }
  const take = () => {
    if (!tryItem) return
    setBefore(profile.rig)
    const next = equip(pickOffer(profile, tryItem.id), tryItem.slot, tryItem.id)
    onChange(next)
    setSlot(tryItem.slot)
    setTrying(next.pendingOffers[0]?.itemIds[0] ?? null)
  }

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
      <RigStage
        rig={shownRig}
        focus={shownSlot}
        style={wide ? { flex: 1 } : { height: Math.max(260, height * 0.4) }}
      >
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => ({
            position: 'absolute',
            top: space.md,
            left: space.md,
            minHeight: touch.minimum,
            paddingHorizontal: space.lg,
            borderRadius: radius.control,
            backgroundColor: pressed ? color.raised : '#180F24CC',
            justifyContent: 'center',
          })}
        >
          <Text style={{ color: color.text, fontSize: 17, fontWeight: '700' }}>Done</Text>
        </Pressable>
        {tryItem && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: space.md,
              right: space.md,
              backgroundColor: color.warning,
              borderRadius: 999,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
            }}
          >
            <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '800' }}>
              Trying it on
            </Text>
          </View>
        )}
      </RigStage>

      <ScrollView
        style={[
          { backgroundColor: color.background },
          wide ? { width: 440, flexGrow: 0 } : { flex: 1 },
        ]}
        contentContainerStyle={{ paddingVertical: space.lg, gap: space.lg, paddingBottom: 48 }}
      >
        {offer && (
          <View style={{ gap: space.md, paddingHorizontal: space.lg }}>
            <IconRow source={icons.offer} size={28}>
              <Text style={{ color: color.warning, fontFamily: displayFont, fontSize: 24 }}>
                {offerTitle(offer)}: pick one
              </Text>
            </IconRow>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {offer.itemIds.map((id) => (
                <Tile
                  key={id}
                  entry={item(id)}
                  chosen={trying === id}
                  onPress={() => setTrying(id)}
                  note={slotLabel[item(id).slot]}
                  style={{ flex: 1, maxWidth: 140 }}
                />
              ))}
            </View>
            <P dim>
              The other{offer.itemIds.length > 2 ? 's' : ''} can come back in a later Offer.
            </P>
          </View>
        )}

        {!tryItem && (
          <>
            <View
              accessibilityRole="tablist"
              style={{ flexDirection: 'row', gap: space.xs, paddingHorizontal: space.lg }}
            >
              {slots.map((option) => {
                const chosen = option === slot
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: chosen }}
                    onPress={() => changeSlot(option)}
                    style={{
                      flex: 1,
                      minHeight: touch.minimum,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderBottomWidth: 4,
                      borderBottomColor: chosen ? color.primary : color.raised,
                    }}
                  >
                    <Text
                      style={{
                        color: chosen ? color.text : color.secondary,
                        fontWeight: '800',
                        fontSize: 16,
                      }}
                    >
                      {slotLabel[option]}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            <ScrollView
              key={slot}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}
            >
              {slot !== 'dog' && slot !== 'move' && slot !== 'bike' && (
                <Tile entry={null} chosen={shownId === null} onPress={() => wear(null)} note="" />
              )}
              {shelf(slot, profile.owned).map((entry) => {
                const owned = profile.owned.includes(entry.id)
                return (
                  <Tile
                    key={entry.id}
                    entry={entry}
                    locked={!owned}
                    chosen={owned && shownId === entry.id}
                    onPress={owned ? () => wear(entry.id) : undefined}
                    note={owned ? '' : `Rank ${unlockRank(entry)}`}
                  />
                )
              })}
            </ScrollView>
          </>
        )}

        <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
          {shown ? (
            <>
              <Text style={s.display}>{shown.name}</Text>
              {shown.slot === 'dog' ? (
                <P>Every Dog rides the same. Pick yours.</P>
              ) : (
                shown.slot !== 'move' && <StatChips stats={shown.stats} />
              )}
              {shown.line && <P dim>{shown.line}</P>}
              {shown.perkText && <P>In Challenge Rides: {shown.perkText}.</P>}
              {tryItem && <Button label={`Take the ${shown.name}`} onPress={take} />}
              {tryItem && (
                <Button
                  kind="secondary"
                  label="Decide later"
                  onPress={() => changeSlot(shown.slot)}
                />
              )}
            </>
          ) : (
            <P dim>Nothing on. Pick something above.</P>
          )}
        </View>

        <View
          style={{
            marginHorizontal: space.lg,
            padding: space.lg,
            gap: space.md,
            backgroundColor: color.panel,
            borderRadius: radius.panel,
          }}
        >
          <H size="sub">{tryItem ? 'Your Rig with this on' : 'Your Rig'}</H>
          <StatBars stats={stats} compare={compare ? rigStats(compare) : undefined} />
          <View style={{ gap: space.xs }}>
            {statNames.map((stat) => (
              <View
                key={stat}
                style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}
              >
                <View
                  style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statTint[stat] }}
                />
                <Text style={{ color: color.secondary, fontSize: 14 }}>
                  {describeEffect(stat, stats)}
                </Text>
              </View>
            ))}
          </View>
          <P dim style={{ fontSize: 14 }}>
            Stats only count in Races. In Challenges, your signature move’s perk and your Upgrades
            do the work.
          </P>
        </View>
      </ScrollView>
    </View>
  )
}

const offerTitle = (offer: Offer): string =>
  offer.bonus === 'depth'
    ? `Depth ${tuning.depthGoal} bonus`
    : offer.bonus === 'ftpTest'
      ? 'FTP test bonus'
      : `Rank ${offer.rank} prize`

function Tile({
  entry,
  chosen,
  locked,
  note,
  onPress,
  style,
}: {
  entry: Item | null
  chosen: boolean
  locked?: boolean
  note: string
  onPress?: () => void
  style?: object
}) {
  const name = locked ? '???' : (entry?.name ?? 'Nothing')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: locked }}
      accessibilityLabel={locked ? `Unknown item, unlocks from ${note}` : name}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: 108,
          padding: space.sm,
          gap: space.xs,
          alignItems: 'center',
          borderRadius: radius.panel,
          borderWidth: 3,
          borderColor: chosen ? (entry?.color ?? color.text) : 'transparent',
          backgroundColor: chosen ? color.raised : color.panel,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
        style,
      ]}
    >
      <View style={{ height: 76, justifyContent: 'center' }}>
        {entry ? (
          <ItemPicture entry={entry} size={76} silhouette={locked} />
        ) : (
          <Text style={{ color: color.outline, fontSize: 34 }}>∅</Text>
        )}
      </View>
      <Text
        numberOfLines={2}
        style={{
          color: locked ? color.secondary : color.text,
          fontSize: 14,
          fontWeight: '700',
          textAlign: 'center',
          minHeight: 36,
        }}
      >
        {name}
      </Text>
      <Text style={{ color: color.secondary, fontSize: 14 }}>
        {locked ? note : chosen ? '✓' : note || ' '}
      </Text>
    </Pressable>
  )
}
