import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { icons } from '../design/art'
import { color, space } from '../design/theme'
import { catalog, item, statNames, type Slot } from '../progression/catalog'
import { rankName } from '../progression/club'
import { describeEffect, rigStats, type Rig } from '../progression/rig'
import { equip, pickOffer, type Profile } from './profile'
import { Button, H, IconRow, ItemCard, P, Panel, StatBars, slotLabel, statLabel } from './ui'

const slots: Slot[] = ['dog', 'bike', 'head', 'neck', 'trail']

export function KennelScreen({ profile, onChange, onBack }: { profile: Profile; onChange: (p: Profile) => void; onBack: () => void }) {
  const [slot, setSlot] = useState<Slot>('bike')
  const [preview, setPreview] = useState<string | null>(null)
  const stats = rigStats(profile.rig)
  const owned = catalog.filter((i) => i.slot === slot && profile.owned.includes(i.id))
  const lockedCount = catalog.filter((i) => i.slot === slot && !profile.owned.includes(i.id)).length
  const equipped = profile.rig[slot]
  const previewRig: Rig | null = preview ? { ...profile.rig, [slot]: preview } : null

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <H size="title">Kennel</H>
        <Button kind="secondary" label="Done" onPress={onBack} />
      </View>

      {profile.pendingOffers.map((offer) => (
        <Panel key={offer.rank} style={{ borderWidth: 2, borderColor: color.warning }}>
          <IconRow source={icons.offer} size={28}><H size="sub">Rank {offer.rank} · {rankName(offer.rank)}: pick one</H></IconRow>
          <P dim>The others go back into the pool and can show up in later Offers.</P>
          {offer.itemIds.map((id) => (
            <ItemCard key={id} id={id} onPress={() => onChange(pickOffer(profile, offer.rank, id))} note="Tap to take it" />
          ))}
        </Panel>
      ))}

      <Panel>
        <H size="sub">Rig stats</H>
        <StatBars stats={previewRig ? rigStats(previewRig) : stats} compare={previewRig ? stats : undefined} />
        <View style={{ gap: 2 }}>
          {statNames.map((stat) => (
            <Text key={stat} style={{ color: color.secondary, fontSize: 13 }}>
              <Text style={{ color: color.text, fontWeight: '700' }}>{statLabel[stat]}</Text> · {describeEffect(stat, previewRig ? rigStats(previewRig) : stats)}
            </Text>
          ))}
        </View>
        <P dim style={{ fontSize: 13 }}>Stats change the race, Shortcuts, Streaks and Rep. They never change your watts or what counts as a Pass.</P>
      </Panel>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {slots.map((s) => (
          <Button key={s} label={slotLabel[s]} kind={s === slot ? 'primary' : 'secondary'} onPress={() => { setSlot(s); setPreview(null) }} />
        ))}
      </View>

      <View style={{ gap: space.sm }}>
        {owned.map((entry) => (
          <ItemCard
            key={entry.id}
            id={entry.id}
            selected={equipped === entry.id}
            note={preview === entry.id && equipped !== entry.id ? 'Previewing · tap again to equip' : undefined}
            onPress={() => {
              if (equipped === entry.id) return
              if (preview === entry.id) { onChange(equip(profile, slot, entry.id)); setPreview(null) }
              else setPreview(entry.id)
            }}
          />
        ))}
        {slot !== 'dog' && slot !== 'bike' && equipped && (
          <Button kind="secondary" label={`Take off ${item(equipped).name}`} onPress={() => onChange(equip(profile, slot, null))} />
        )}
        <P dim>{lockedCount} more {slotLabel[slot].toLowerCase()} item{lockedCount === 1 ? '' : 's'} unlock through Club Ranks.</P>
      </View>
    </ScrollView>
  )
}
