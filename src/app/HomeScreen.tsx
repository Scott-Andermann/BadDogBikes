import type { ReactNode } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import type { Sensors } from '../ble/sensors'
import { icons } from '../design/art'
import { color, displayFont, radius, space } from '../design/theme'
import { RigStage } from '../kennel/RigStage'
import { currentChain, ridesThisWeek } from '../progression/chain'
import { rankForRep, rankName, repForRank } from '../progression/club'
import { PastAchievements } from './AchievementPanels'
import { ftpTestDue, type Profile } from './profile'
import { TestDuePanel } from './repPanels'
import { localDay } from './storage'
import { Bar, IconRow } from './ui'
import { useSensors } from './useSensors'

type Props = {
  profile: Profile
  sensors: Sensors
  onRide: () => void
  onGarage: () => void
  onSettings: () => void
  onRecords: () => void
  onRampTest: () => void
}

export function HomeScreen({
  profile,
  sensors,
  onRide,
  onGarage,
  onSettings,
  onRecords,
  onRampTest,
}: Props) {
  const { width, height } = useWindowDimensions()
  const wide = width > height
  const { connection } = useSensors(sensors)
  const offers = profile.pendingOffers.length
  const prizes = offers === 1 ? '1 new prize' : `${offers} new prizes`
  const trainer = !sensors.available
    ? null
    : connection === 'connected'
      ? 'Trainer connected'
      : connection === 'connecting'
        ? 'Connecting…'
        : 'No trainer'

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
      <RigStage rig={profile.rig} focus="dog" covered={{ top: 28, bottom: 20 }} style={{ flex: 1 }}>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: space.md,
            left: space.lg,
            right: space.lg,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
          }}
        >
          <RankBadge rep={profile.rep} />
          <ChainBadge profile={profile} today={localDay(profile.dayOffset)} />
        </View>
      </RigStage>
      <ScrollView
        style={[
          { backgroundColor: color.background, flexGrow: 0 },
          wide && { width: '45%', maxWidth: 440 },
        ]}
        contentContainerStyle={{
          padding: space.lg,
          gap: space.md,
          ...(wide && { flexGrow: 1, justifyContent: 'center' }),
        }}
      >
        <MenuItem label="Ride" main onPress={onRide} />
        <MenuItem label="Garage" note={offers > 0 ? prizes : undefined} onPress={onGarage}>
          {offers > 0 && (
            <View
              style={{
                backgroundColor: color.warning,
                borderRadius: 999,
                paddingHorizontal: space.md,
                paddingVertical: space.xs,
              }}
            >
              <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '800' }}>
                {prizes}
              </Text>
            </View>
          )}
        </MenuItem>
        <MenuItem label="Settings" note={trainer ?? undefined} onPress={onSettings}>
          {trainer && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: connection === 'connected' ? color.connected : color.outline,
                }}
              />
              <Text style={{ color: color.secondary, fontSize: 14 }}>{trainer}</Text>
            </View>
          )}
        </MenuItem>
        <MenuItem label="Records Hall" onPress={onRecords} />
        {!!profile.achievements?.fromPast && (
          <PastAchievements count={profile.achievements.fromPast} onSee={onRecords} />
        )}
        {ftpTestDue(profile) && <TestDuePanel onRampTest={onRampTest} />}
      </ScrollView>
    </View>
  )
}

/** `note` says what `children` show, for screen readers. */
function MenuItem({
  label,
  note,
  main,
  onPress,
  children,
}: {
  label: string
  note?: string
  main?: boolean
  onPress: () => void
  children?: ReactNode
}) {
  const tint = main ? color.onPrimary : color.text
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}, ${note}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: main ? 98 : 72,
        borderRadius: radius.panel,
        paddingHorizontal: 18,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.md,
        backgroundColor: main
          ? pressed
            ? color.pressed
            : color.primary
          : pressed
            ? color.raised
            : color.panel,
      })}
    >
      <Text style={{ color: tint, fontFamily: displayFont, fontSize: main ? 40 : 24 }}>
        {label}
      </Text>
      {main ? <Text style={{ color: tint, fontSize: 36, fontWeight: '700' }}>›</Text> : children}
    </Pressable>
  )
}

function RankBadge({ rep }: { rep: number }) {
  const rank = rankForRep(rep)
  const floor = repForRank(rank)
  const next = repForRank(rank + 1)
  return (
    <View
      style={{
        backgroundColor: '#180F24CC',
        borderRadius: radius.control,
        padding: space.md,
        gap: space.xs,
        width: 168,
      }}
    >
      <Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>
        Rank {rank} {rankName(rank)}
      </Text>
      <Bar value={rep - floor} max={next - floor} />
      <Text style={{ color: color.secondary, fontSize: 14 }}>
        {(next - rep).toLocaleString()} Rep to go
      </Text>
    </View>
  )
}

function ChainBadge({ profile, today }: { profile: Profile; today: string }) {
  const chain = currentChain(profile.chain, today)
  const rides = ridesThisWeek(profile.chain, today)
  const note =
    chain === 0
      ? 'Ride to start one'
      : `${rides} of ${profile.chainGoal} this week${rides >= profile.chainGoal ? ' ✓' : ''}`
  return (
    <View
      style={{
        backgroundColor: '#180F24CC',
        borderRadius: radius.control,
        padding: space.md,
        alignItems: 'flex-end',
      }}
    >
      <IconRow source={icons.chain}>
        <Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>Chain {chain}</Text>
      </IconRow>
      <Text style={{ color: color.secondary, fontSize: 14 }}>{note}</Text>
    </View>
  )
}
