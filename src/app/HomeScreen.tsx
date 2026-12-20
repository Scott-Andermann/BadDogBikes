import { useState } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { icons } from '../design/art'
import { color, displayFont, radius, space, touch } from '../design/theme'
import { RigStage } from '../kennel/RigStage'
import { signatures } from '../kennel/signatures'
import { item, type Slot } from '../progression/catalog'
import { currentChain, ridesThisWeek } from '../progression/chain'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { tuning } from '../progression/tuning'
import { ftpTestDue, type Profile } from './profile'
import { TestDuePanel } from './repPanels'
import { localDay } from './storage'
import { Bar, Button, Icon, IconRow, ItemPicture, s, slotLabel } from './ui'

type Props = {
  profile: Profile
  onRide: () => void
  onKennel: (slot: Slot) => void
  onRampTest: () => void
  onEditFtp: () => void
  onChainGoal: (goal: number) => void
  onDemo: (action: 'nextDay' | 'skipDays' | 'addRep' | 'reset') => void
}

const slots: Slot[] = ['dog', 'bike', 'head', 'neck', 'trail']

export function HomeScreen({ profile, onRide, onKennel, onRampTest, onEditFtp, onChainGoal, onDemo }: Props) {
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const [demoOpen, setDemoOpen] = useState(false)
  const today = localDay(profile.dayOffset)
  const offers = profile.pendingOffers.length
  const goal = profile.chainGoal
  const tested = profile.ftpSource === 'tested'
  const ftpNote = tested ? 'Tested' : profile.ftpSource === 'estimated' ? 'From weight' : 'Entered'

  const dog = item(profile.rig.dog)

  const stage = (
    <RigStage rig={profile.rig} focus="dog" covered={wide ? { top: 24, bottom: 116 } : { top: 28, bottom: 92 }} style={wide ? { flex: 1 } : { height: Math.max(300, height * 0.42) }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: space.md, left: space.lg, right: space.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <RankBadge rep={profile.rep} />
        <ChainBadge profile={profile} today={today} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', bottom: space.md, left: space.lg, right: space.lg, alignItems: 'center' }}>
        <Text style={[s.display, { fontSize: wide ? 56 : 40, lineHeight: wide ? 62 : 46, textShadowColor: color.background, textShadowRadius: 12 }]}>{dog.name}</Text>
        <View style={{ backgroundColor: '#180F24CC', borderRadius: 999, paddingHorizontal: space.md, paddingVertical: space.xs }}>
          <Text style={{ color: color.text, fontSize: 14, fontWeight: '600' }}>Tap for the {signatures[dog.id]?.name}</Text>
        </View>
      </View>
    </RigStage>
  )

  const controls = (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: color.background }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xl }}>
        {offers > 0 && (
          <Pressable accessibilityRole="button" onPress={() => onKennel('dog')}
            style={({ pressed }) => ({ backgroundColor: color.warning, opacity: pressed ? 0.85 : 1, borderRadius: radius.panel, padding: space.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon source={icons.offer} size={32} />
              <Text style={{ color: color.onPrimary, fontFamily: displayFont, fontSize: 20 }}>{offers === 1 ? 'New prize to pick' : `${offers} new prizes to pick`}</Text>
            </View>
            <Text style={{ color: color.onPrimary, fontSize: 17, fontWeight: '800' }}>Open</Text>
          </Pressable>
        )}

        {ftpTestDue(profile) && <TestDuePanel onRampTest={onRampTest} />}

        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {slots.map((slot) => {
            const id = profile.rig[slot]
            return (
              <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`Change ${slotLabel[slot]}: ${id ? item(id).name : 'empty'}`} onPress={() => onKennel(slot)}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: space.xs, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                <View style={{ width: '100%', aspectRatio: 1, maxWidth: 84, borderRadius: radius.panel, backgroundColor: color.panel, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: id ? item(id).color : color.raised }}>
                  {id ? <ItemPicture entry={item(id)} /> : <Text style={{ color: color.outline, fontSize: 28 }}>+</Text>}
                </View>
                <Text style={{ color: color.secondary, fontSize: 14, fontWeight: '600' }}>{slotLabel[slot]}</Text>
              </Pressable>
            )
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.panel, backgroundColor: color.panel, borderWidth: 2, borderColor: tested ? color.panel : color.warning }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Change FTP: ${profile.ftp} watts, ${ftpNote}`} onPress={onEditFtp}
            style={({ pressed }) => ({ flex: 1, minHeight: touch.minimum, paddingHorizontal: space.sm, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ color: color.text, fontSize: 18, fontWeight: '800' }}>FTP {profile.ftp} W</Text>
            <Text style={{ color: color.secondary, fontSize: 14 }}>{ftpNote} · Change</Text>
          </Pressable>
          <Button style={{ paddingHorizontal: space.md }} kind={tested ? 'secondary' : 'primary'} label="Ramp Test" onPress={onRampTest} />
        </View>
        <Text style={{ color: color.secondary, fontSize: 14 }}>Finishing a Ramp Test starts every Depth again at 1.</Text>

        <View style={{ gap: space.sm, padding: space.lg, borderRadius: radius.panel, backgroundColor: color.panel }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text style={{ flex: 1, color: color.text, fontSize: 18, fontWeight: '800' }}>Chain goal: {goal} {goal === 1 ? 'day' : 'days'} a week</Text>
            <Button kind="secondary" style={{ paddingHorizontal: space.md }} label="−" accessibilityLabel="Lower Chain goal" disabled={goal <= tuning.chainGoal.min} onPress={() => onChainGoal(goal - 1)} />
            <Button kind="secondary" style={{ paddingHorizontal: space.md }} label="+" accessibilityLabel="Raise Chain goal" disabled={goal >= tuning.chainGoal.max} onPress={() => onChainGoal(goal + 1)} />
          </View>
          <Text style={{ color: color.secondary, fontSize: 14 }}>Meet it Monday to Sunday to keep your Chain. The week a Chain starts is free, and a higher goal counts from your next week.</Text>
        </View>

        <View style={{ gap: space.md }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: demoOpen }} onPress={() => setDemoOpen(!demoOpen)} style={{ minHeight: touch.minimum, justifyContent: 'center' }}>
            <Text style={{ color: color.secondary, fontSize: 14, fontWeight: '600' }}>{demoOpen ? '▾' : '▸'} Demo controls</Text>
          </Pressable>
          {demoOpen && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <Button kind="secondary" label="Next day" onPress={() => onDemo('nextDay')} />
              <Button kind="secondary" label="Skip 2 days" onPress={() => onDemo('skipDays')} />
              <Button kind="secondary" label="+5,000 Rep" onPress={() => onDemo('addRep')} />
              <Button kind="secondary" label="Reset save" onPress={() => onDemo('reset')} />
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ padding: space.lg, paddingTop: space.md, gap: space.sm, backgroundColor: color.background }}>
        <Button label="Ride" onPress={onRide} style={{ minHeight: 64 }} />
      </View>
    </>
  )

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
      {stage}
      <View style={wide ? { width: 440 } : { flex: 1 }}>{controls}</View>
    </View>
  )
}

function RankBadge({ rep }: { rep: number }) {
  const rank = rankForRep(rep)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  return (
    <View style={{ backgroundColor: '#180F24CC', borderRadius: radius.control, padding: space.md, gap: space.xs, width: 168 }}>
      <Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>Rank {rank} {rankName(rank)}</Text>
      <Bar value={rep - floor} max={next - floor} />
      <Text style={{ color: color.secondary, fontSize: 14 }}>{(next - rep).toLocaleString()} Rep to go</Text>
    </View>
  )
}

function ChainBadge({ profile, today }: { profile: Profile; today: string }) {
  const chain = currentChain(profile.chain, today)
  const rides = ridesThisWeek(profile.chain, today)
  const note = chain === 0 ? 'Ride to start one' : `${rides} of ${profile.chainGoal} this week${rides >= profile.chainGoal ? ' ✓' : ''}`
  return (
    <View style={{ backgroundColor: '#180F24CC', borderRadius: radius.control, padding: space.md, alignItems: 'flex-end' }}>
      <IconRow source={icons.chain}><Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>Chain {chain}</Text></IconRow>
      <Text style={{ color: color.secondary, fontSize: 14 }}>{note}</Text>
    </View>
  )
}
