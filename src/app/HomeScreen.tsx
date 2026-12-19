import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, View } from 'react-native'
import { art, icons } from '../design/art'
import { color, regions, space } from '../design/theme'
import { item } from '../progression/catalog'
import { chainBreaksAfter, currentChain } from '../progression/chain'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { rigStats } from '../progression/rig'
import type { Profile } from './profile'
import { localDay } from './storage'
import { Bar, Button, H, Icon, IconRow, ItemSwatch, P, Panel, StatBars } from './ui'
import { rideLengths, rideMinutes, rideTypes, type RideLength, type RideType } from './ridePlan'

type Props = {
  profile: Profile
  onStart: (type: RideType, length: RideLength) => void
  onKennel: () => void
  onRampTest: () => void
  onEditFtp: () => void
  onDemo: (action: 'nextDay' | 'skipDays' | 'addRep' | 'reset') => void
}

export function HomeScreen({ profile, onStart, onKennel, onRampTest, onEditFtp, onDemo }: Props) {
  const today = localDay(profile.dayOffset)
  const rank = rankForRep(profile.rep)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  const chain = currentChain(profile.chain, today)
  const breaks = chainBreaksAfter(profile.chain)
  const rodeToday = profile.chain.lastRideDay === today
  const [type, setType] = useState<RideType>('Threshold')
  const ride = rideTypes[type]
  const tested = profile.ftpSource === 'tested'

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Image source={art.portrait} style={{ width: 56, height: 56, borderRadius: 28 }} />
        <View>
          <H size="title">badDogBikes</H>
          <P dim>Neon Alley Bike Club · demo</P>
        </View>
      </View>

      <Panel>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <H>Rank {rank} · {rankName(rank)}</H>
          <P dim>{profile.rep.toLocaleString()} Rep</P>
        </View>
        <Bar value={profile.rep - floor} max={next - floor} height={12} />
        <P dim>{(next - profile.rep).toLocaleString()} Rep to Rank {rank + 1} · {rankName(rank + 1)}</P>
      </Panel>

      <View style={{ flexDirection: 'row', gap: space.lg }}>
        <Panel style={{ flex: 1 }}>
          <P dim>Chain</P>
          <IconRow source={icons.chain} size={28}><H>{chain} day{chain === 1 ? '' : 's'}</H></IconRow>
          <P dim style={{ fontSize: 13 }}>
            {rodeToday ? 'Ridden today ✓' : chain > 0 && breaks ? `Ride by ${breaks} to keep it` : 'Ride 20+ min to start one'}
          </P>
        </Panel>
        <Panel style={{ flex: 1 }}>
          <P dim>{ride.region}</P>
          <H>Depth {profile.depths[type]}</H>
          <P dim style={{ fontSize: 13 }}>Beat the Boss to go deeper</P>
        </Panel>
      </View>

      <Pressable onPress={onKennel} accessibilityRole="button">
        <Panel>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <H size="sub">Your Rig</H>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {profile.pendingOffers.length > 0 && <Icon source={icons.offer} />}
              <Text style={{ color: color.primary, fontWeight: '700' }}>
                {profile.pendingOffers.length > 0 ? `${profile.pendingOffers.length} Offer${profile.pendingOffers.length > 1 ? 's' : ''} waiting · ` : ''}Kennel ›
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {[profile.rig.dog, profile.rig.bike, profile.rig.head, profile.rig.neck, profile.rig.trail].map((id, i) =>
              id ? <ItemSwatch key={i} entry={item(id)} /> : <View key={i} style={{ width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: color.outline, borderStyle: 'dashed' }} />,
            )}
          </View>
          <StatBars stats={rigStats(profile.rig)} />
        </Panel>
      </Pressable>

      <Panel style={tested ? undefined : { borderWidth: 2, borderColor: color.warning }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <H>FTP {profile.ftp} W</H>
          <P dim>{tested ? 'from your Ramp Test' : profile.ftpSource === 'estimated' ? 'estimated from weight' : 'entered by you'}</P>
        </View>
        <P dim>{tested ? 'Test again when your Rides start to feel easy.' : 'Race the Pacer to find your real FTP, so every Ride has the right watts.'}</P>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button style={{ flex: 2, paddingHorizontal: space.sm }} kind={tested ? 'secondary' : 'primary'} label="Ramp Test · ≈20 min" onPress={onRampTest} />
          <Button style={{ flex: 1, paddingHorizontal: space.sm }} kind="secondary" label="Change" onPress={onEditFtp} />
        </View>
      </Panel>

      <Panel>
        <H size="sub">Start a Ride</H>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.sm }}>
          {(Object.keys(rideTypes) as RideType[]).map((option) => {
            const chosen = option === type
            return (
              <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={() => setType(option)}
                style={{ flex: 1, minHeight: 64, borderRadius: 12, borderWidth: 2, borderColor: chosen ? regions[option].accent : color.raised, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center', padding: space.sm }}>
                <Text style={{ color: regions[option].accent, fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{chosen ? '✓ ' : ''}{rideTypes[option].region}</Text>
                <Text style={{ color: color.secondary, fontSize: 13 }}>{option}</Text>
              </Pressable>
            )
          })}
        </View>
        <P dim>{ride.hint} Each demo Challenge lasts 60 s and stands in for {ride.challengeMinutes} minutes.</P>
        {(Object.keys(rideLengths) as RideLength[]).map((length) => (
          <Button
            key={length}
            label={`${rideLengths[length]} · ${ride.challenges[length]} Challenges · ≈${rideMinutes(type, length)} min`}
            kind={length === 'standard' ? 'primary' : 'secondary'}
            onPress={() => onStart(type, length)}
          />
        ))}
      </Panel>

      <Panel>
        <H size="sub">Demo controls</H>
        <P dim>Today is {today}. Move the calendar to try the Chain, or add Rep to see Club Ranks.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button kind="secondary" label="Next day" onPress={() => onDemo('nextDay')} />
          <Button kind="secondary" label="Skip 2 days" onPress={() => onDemo('skipDays')} />
          <Button kind="secondary" label="+5,000 Rep" onPress={() => onDemo('addRep')} />
          <Button kind="secondary" label="Reset save" onPress={() => onDemo('reset')} />
        </View>
      </Panel>
    </ScrollView>
  )
}
