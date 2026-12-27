import { useState } from 'react'
import { Platform, Pressable, ScrollView, Text, View } from 'react-native'
import type { Sensors } from '../ble/sensors'
import { color, space, touch } from '../design/theme'
import { tuning } from '../progression/tuning'
import { BackupPanel } from './BackupPanel'
import { padsAllowed } from './pads'
import { ftpNote, riderKgRange, type Profile } from './profile'
import type { Rider } from './RideScreen'
import { SensorsPanel } from './SensorsPanel'
import { RaceSettings, type RaceSettingsValues } from './RaceSettings'
import { Button, H, P, Panel, ScreenHeader, s, Step, Toggle } from './ui'

/** How a ride without a trainer behaves. Kept until the app closes. */
export type DemoOptions = { short: boolean; rider: Rider; fastRace: boolean }
export type DemoAction = 'nextDay' | 'skipDays' | 'addRep' | 'reset'

const riders: Record<Rider, string> = {
  pads: 'On-screen pads',
  perfect: 'Perfect',
  fading: 'Fading',
  'cadence-collapse': 'Cadence collapse',
  'disconnect-reconnect': 'Disconnect',
}

type Props = {
  profile: Profile
  sensors: Sensors
  demo: DemoOptions
  onBack: () => void
  onWeight: (kg: number) => void
  onRaceSettings: (change: Partial<RaceSettingsValues>) => void
  onEditFtp: () => void
  onChainGoal: (goal: number) => void
  onDemo: (change: Partial<DemoOptions>) => void
  onDemoAction: (action: DemoAction) => void
  /** Resolves once every finished Ride has been saved. */
  settled: () => Promise<void>
  /** The profile a restored backup brought, which the app must use from now on. */
  onRestored: (profile: Profile) => void
}

export function SettingsScreen({
  profile,
  sensors,
  demo,
  onBack,
  onWeight,
  onRaceSettings,
  onEditFtp,
  onChainGoal,
  onDemo,
  onDemoAction,
  settled,
  onRestored,
}: Props) {
  const [demoOpen, setDemoOpen] = useState(false)
  const kg = profile.riderKg
  const goal = profile.chainGoal
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <ScreenHeader title="Settings" onBack={onBack} />
      <ScrollView contentContainerStyle={s.page}>
        <SensorsPanel sensors={sensors} />

        <Panel>
          <H size="sub">Rider</H>
          <View style={row}>
            <P style={{ fontWeight: '700' }}>Weight</P>
            <View style={row}>
              <Step
                label="Lower weight by 1 kg"
                glyph="−"
                disabled={kg <= riderKgRange.min}
                onPress={() => onWeight(kg - 1)}
              />
              <Text
                accessibilityLabel={`${kg} kilograms`}
                style={{
                  color: color.text,
                  fontSize: 20,
                  fontWeight: '800',
                  minWidth: 72,
                  textAlign: 'center',
                }}
              >
                {kg} kg
              </Text>
              <Step
                label="Raise weight by 1 kg"
                glyph="+"
                disabled={kg >= riderKgRange.max}
                onPress={() => onWeight(kg + 1)}
              />
            </View>
          </View>
          <View style={row}>
            <View style={{ flex: 1 }}>
              <P style={{ fontWeight: '700' }}>FTP {profile.ftp} W</P>
              <P dim style={{ fontSize: 14 }}>
                {ftpNote(profile)}
              </P>
            </View>
            <Button
              kind="secondary"
              label="Change"
              accessibilityLabel="Change FTP"
              style={{ paddingHorizontal: space.lg }}
              onPress={onEditFtp}
            />
          </View>
        </Panel>

        <Panel>
          <View style={row}>
            <H size="sub">Chain goal</H>
            <View style={row}>
              <Step
                label="Lower Chain goal"
                glyph="−"
                disabled={goal <= tuning.chainGoal.min}
                onPress={() => onChainGoal(goal - 1)}
              />
              <P>
                {goal} {goal === 1 ? 'day' : 'days'} a week
              </P>
              <Step
                label="Raise Chain goal"
                glyph="+"
                disabled={goal >= tuning.chainGoal.max}
                onPress={() => onChainGoal(goal + 1)}
              />
            </View>
          </View>
          <P dim>
            Meet it Monday to Sunday to keep your Chain. The week a Chain starts is free, and a
            higher goal counts from next week.
          </P>
        </Panel>

        <RaceSettings profile={profile} onChange={onRaceSettings} />

        {Platform.OS === 'web' && (
          <BackupPanel profile={profile} settled={settled} onRestored={onRestored} />
        )}

        {padsAllowed && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: demoOpen }}
              onPress={() => setDemoOpen(!demoOpen)}
              style={{ minHeight: touch.minimum, justifyContent: 'center' }}
            >
              <Text style={{ color: color.secondary, fontSize: 14, fontWeight: '600' }}>
                {demoOpen ? '▾' : '▸'} Demo controls
              </Text>
            </Pressable>
            {demoOpen && (
              <Panel>
                <P dim>These apply to rides without a trainer.</P>
                <Toggle
                  label="Short Training Ride"
                  on={demo.short}
                  onPress={() => onDemo({ short: !demo.short })}
                  note="Each Challenge lasts 60 s and earns the Rep of the full Ride."
                />
                <Toggle
                  label="Race at ×3 speed"
                  on={demo.fastRace}
                  onPress={() => onDemo({ fastRace: !demo.fastRace })}
                  note="A lap takes about 3 minutes instead of 9. Not on Routes."
                />
                <P style={{ fontWeight: '700' }}>Who pedals a Training Ride</P>
                <View style={wrap}>
                  {(Object.keys(riders) as Rider[]).map((option) => (
                    <Button
                      key={option}
                      kind="secondary"
                      label={`${option === demo.rider ? '✓ ' : ''}${riders[option]}`}
                      onPress={() => onDemo({ rider: option })}
                    />
                  ))}
                </View>
                <P style={{ fontWeight: '700' }}>Save</P>
                <View style={wrap}>
                  <Button
                    kind="secondary"
                    label="Next day"
                    onPress={() => onDemoAction('nextDay')}
                  />
                  <Button
                    kind="secondary"
                    label="Skip 2 days"
                    onPress={() => onDemoAction('skipDays')}
                  />
                  <Button
                    kind="secondary"
                    label="+5,000 Rep"
                    onPress={() => onDemoAction('addRep')}
                  />
                  <Button
                    kind="secondary"
                    label="Reset save"
                    onPress={() => onDemoAction('reset')}
                  />
                </View>
              </Panel>
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const row = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: space.sm,
} as const
const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const
