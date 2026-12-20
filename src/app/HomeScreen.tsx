import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { art, icons } from '../design/art'
import { color, displayFont, radius, regions, space, touch } from '../design/theme'
import { routes } from '../race/routes'
import { RigStage } from '../kennel/RigStage'
import { signatures } from '../kennel/signatures'
import { catalog, item, type Slot } from '../progression/catalog'
import { chainBreaksAfter, currentChain } from '../progression/chain'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { equip, type Profile } from './profile'
import { RaceSetup, type RaceChoice } from './RaceSetup'
import { RoutesPanel } from './RoutesPanel'
import { localDay } from './storage'
import { Bar, Button, Icon, IconRow, ItemPicture, P, s, slotLabel } from './ui'
import { buildRide, rideDurations, rideTypes, type BuiltRide, type RideType } from './ridePlan'
import type { Rider } from './RideScreen'

type Props = {
  profile: Profile
  onPair: (ride: BuiltRide) => void
  onStart: (ride: BuiltRide, rider: Rider) => void
  onRace: (choice: RaceChoice) => void
  onKennel: (slot: Slot) => void
  onChange: (profile: Profile) => void
  onRampTest: () => void
  onEditFtp: () => void
  onRoute: (routeId: string, laps: number) => void
  onWeight: (kg: number) => void
  onDemo: (action: 'nextDay' | 'skipDays' | 'addRep' | 'reset') => void
}

const slots: Slot[] = ['dog', 'bike', 'head', 'neck', 'trail']
const riders: Record<Rider, string> = { pads: 'On-screen pads', perfect: 'Perfect', fading: 'Fading', 'cadence-collapse': 'Cadence collapse', 'disconnect-reconnect': 'Disconnect' }
const regionArt = { Threshold: art.regionThreshold, Endurance: art.regionEndurance, 'VO2 Max': art.regionVO2 }

export function HomeScreen({ profile, onPair, onStart, onRace, onKennel, onChange, onRampTest, onEditFtp, onRoute, onWeight, onDemo }: Props) {
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const [type, setType] = useState<RideType>('Threshold')
  // Kept as a position, because each Region has its own lengths.
  const [length, setLength] = useState(1)
  const [demoRide, setDemoRide] = useState(true)
  const [rider, setRider] = useState<Rider>('pads')
  const [demoOpen, setDemoOpen] = useState(false)
  const today = localDay(profile.dayOffset)
  const offers = profile.pendingOffers.length
  const rideOptions = { type, minutes: rideDurations[type][length]!, depth: profile.depths[type], ftp: profile.ftp, seed: profile.rideCount }
  const ride = buildRide({ ...rideOptions, demo: demoRide })
  const tested = profile.ftpSource === 'tested'
  const ftpNote = tested ? 'Tested' : profile.ftpSource === 'estimated' ? 'From weight' : 'Entered'

  const dogs = catalog.filter((i) => i.slot === 'dog' && profile.owned.includes(i.id))
  const dog = item(profile.rig.dog)
  const step = (by: number) => {
    const next = dogs[(dogs.findIndex((d) => d.id === dog.id) + by + dogs.length) % dogs.length]!
    onChange(equip(profile, 'dog', next.id))
  }

  const stage = (
    <RigStage rig={profile.rig} focus="dog" covered={wide ? { top: 24, bottom: 116 } : { top: 28, bottom: 92 }} style={wide ? { flex: 1 } : { height: Math.max(300, height * 0.42) }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: space.md, left: space.lg, right: space.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <RankBadge rep={profile.rep} />
        <ChainBadge profile={profile} today={today} />
      </View>
      {dogs.length > 1 && <Arrow side="left" label="Previous Dog" onPress={() => step(-1)} />}
      {dogs.length > 1 && <Arrow side="right" label="Next Dog" onPress={() => step(1)} />}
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

        <View style={{ gap: space.md }}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Region" style={{ flexDirection: 'row', gap: space.sm }}>
            {(Object.keys(rideTypes) as RideType[]).map((option) => {
              const chosen = option === type
              return (
                <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={() => setType(option)}
                  style={{ flex: 1, height: 112, justifyContent: 'flex-end', borderRadius: radius.panel, borderWidth: 3, borderColor: chosen ? regions[option].accent : color.raised, overflow: 'hidden' }}>
                  <Image source={regionArt[option]} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: chosen ? 1 : 0.5 }} />
                  <View style={{ backgroundColor: '#180F24CC', paddingHorizontal: space.sm, paddingVertical: space.sm }}>
                    <Text style={{ color: regions[option].accent, fontWeight: '800', fontSize: 16 }}>{chosen ? '✓ ' : ''}{rideTypes[option].region}</Text>
                    <Text style={{ color: color.text, fontSize: 14 }}>{option}, Depth {profile.depths[option]}</Text>
                  </View>
                </Pressable>
              )
            })}
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel="Ride length" style={{ flexDirection: 'row', backgroundColor: color.panel, borderRadius: radius.control, padding: space.xs }}>
            {rideDurations[type].map((minutes, option) => {
              const chosen = option === length
              return (
                <Pressable key={minutes} accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={() => setLength(option)}
                  style={{ flex: 1, minHeight: touch.minimum, borderRadius: radius.control - 2, backgroundColor: chosen ? color.raised : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: chosen ? color.text : color.secondary, fontWeight: '700', fontSize: 16 }}>{chosen ? '✓ ' : ''}{minutes} min</Text>
                </Pressable>
              )
            })}
          </View>
          <P dim>{rideTypes[type].hint}</P>
        </View>

        <RaceSetup rider={profile} onRace={onRace} />

        <RoutesPanel routes={routes} bests={profile.routeBests} riderKg={profile.riderKg} onWeight={onWeight} onRide={onRoute} />

        <View style={{ gap: space.md }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: demoOpen }} onPress={() => setDemoOpen(!demoOpen)} style={{ minHeight: touch.minimum, justifyContent: 'center' }}>
            <Text style={{ color: color.secondary, fontSize: 14, fontWeight: '600' }}>{demoOpen ? '▾' : '▸'} Demo controls</Text>
          </Pressable>
          {demoOpen && (
            <>
              <Button kind="secondary" label={`${demoRide ? '✓ ' : ''}Short demo Ride`} onPress={() => setDemoRide(!demoRide)} />
              <P dim>{demoRide ? 'Each Challenge lasts 60 s and earns the Rep of the full Ride.' : 'Rides run at full length, in real time.'} Today is {today}.</P>
              <P dim>Who pedals</P>
              <View accessibilityRole="radiogroup" accessibilityLabel="Who pedals" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {(Object.keys(riders) as Rider[]).map((option) => (
                  <Button key={option} kind="secondary" label={`${option === rider ? '✓ ' : ''}${riders[option]}`} onPress={() => setRider(option)} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Button kind="secondary" label="Next day" onPress={() => onDemo('nextDay')} />
                <Button kind="secondary" label="Skip 2 days" onPress={() => onDemo('skipDays')} />
                <Button kind="secondary" label="+5,000 Rep" onPress={() => onDemo('addRep')} />
                <Button kind="secondary" label="Reset save" onPress={() => onDemo('reset')} />
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View style={{ padding: space.lg, paddingTop: space.md, gap: space.sm, backgroundColor: color.background }}>
        <Button kind="secondary" label="Ride with Bluetooth trainer" onPress={() => onPair(buildRide({ ...rideOptions, demo: false }))} />
        <Pressable accessibilityRole="button" onPress={() => onStart(ride, rider)}
          style={({ pressed }) => ({ minHeight: 68, borderRadius: 20, backgroundColor: pressed ? color.pressed : color.primary, alignItems: 'center', justifyContent: 'center', borderBottomWidth: pressed ? 2 : 6, borderBottomColor: '#B84A45' })}>
          <Text style={{ color: color.onPrimary, fontFamily: displayFont, fontSize: 28 }}>Ride</Text>
          <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '700' }}>{ride.rivals.length} Challenges in {rideTypes[type].region}{demoRide ? ' · short demo' : ''}</Text>
        </Pressable>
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
  const breaks = chainBreaksAfter(profile.chain)
  const note = profile.chain.lastRideDay === today ? 'Ridden today ✓' : chain > 0 && breaks ? `Ride by ${breaks.slice(5)}` : 'Ride to start one'
  return (
    <View style={{ backgroundColor: '#180F24CC', borderRadius: radius.control, padding: space.md, alignItems: 'flex-end' }}>
      <IconRow source={icons.chain}><Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>Chain {chain}</Text></IconRow>
      <Text style={{ color: color.secondary, fontSize: 14 }}>{note}</Text>
    </View>
  )
}

function Arrow({ side, label, onPress }: { side: 'left' | 'right'; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ position: 'absolute', [side]: space.md, top: '52%', width: 52, height: 52, borderRadius: 26, backgroundColor: pressed ? color.raised : '#180F24CC', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] })}>
      <Text style={{ color: color.text, fontSize: 30, lineHeight: 34, fontWeight: '700' }}>{side === 'left' ? '‹' : '›'}</Text>
    </Pressable>
  )
}
