import { useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, Text, View } from 'react-native'
import type { Sensors } from '../ble/sensors'
import { color, space, touch } from '../design/theme'
import { tuning } from '../progression/tuning'
import { enableVoice } from '../voice/useVoiceCards'
import type { LapTimeDisplay } from './lapTimeBanner'
import { BackupPanel } from './BackupPanel'
import { ftpNote, riderKgRange, type BrakeSettings, type Profile, type TrapSoundSettings } from './profile'
import type { Rider } from './RideScreen'
import { SensorsPanel } from './SensorsPanel'
import { VolumeSlider } from './TrapSoundControls'
import { createTrapSoundPlayer } from './trapSoundPlayer'
import { Button, H, P, Panel, ScreenHeader, s, Step, Toggle } from './ui'

/** How a ride without a trainer behaves. Kept until the app closes. */
export type DemoOptions = { short: boolean; rider: Rider; fastRace: boolean }
export type DemoAction = 'nextDay' | 'skipDays' | 'addRep' | 'reset'

const riders: Record<Rider, string> = { pads: 'On-screen pads', perfect: 'Perfect', fading: 'Fading', 'cadence-collapse': 'Cadence collapse', 'disconnect-reconnect': 'Disconnect' }

const lapTimeOptions = [
  { value: 'all', label: 'Every lap' },
  { value: 'personalBest', label: 'Personal bests only' },
  { value: 'off', label: 'Off' },
] as const

type Props = {
  profile: Profile
  sensors: Sensors
  demo: DemoOptions
  onBack: () => void
  onWeight: (kg: number) => void
  onTrapSounds: (change: Partial<TrapSoundSettings>) => void
  onBraking: (change: Partial<BrakeSettings>) => void
  onVoice: (on: boolean) => void
  onLapTimeDisplay: (mode: LapTimeDisplay) => void
  onEditFtp: () => void
  onChainGoal: (goal: number) => void
  onDemo: (change: Partial<DemoOptions>) => void
  onDemoAction: (action: DemoAction) => void
  /** Resolves once every finished Ride has been saved. */
  settled: () => Promise<void>
  /** The profile a restored backup brought, which the app must use from now on. */
  onRestored: (profile: Profile) => void
}

export function SettingsScreen({ profile, sensors, demo, onBack, onWeight, onTrapSounds, onBraking, onVoice, onLapTimeDisplay, onEditFtp, onChainGoal, onDemo, onDemoAction, settled, onRestored }: Props) {
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)
  const kg = profile.riderKg
  const goal = profile.chainGoal
  const [player] = useState(createTrapSoundPlayer)
  useEffect(() => player.stop, [])

  const toggleVoice = async () => {
    if (profile.voiceCards) { onVoice(false); return }
    const works = await enableVoice()
    if (works) onVoice(true)
    setVoiceNote(works ? null : 'Voice isn’t available here. Tap your cards instead.')
  }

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
              <Step label="Lower weight by 1 kg" glyph="−" disabled={kg <= riderKgRange.min} onPress={() => onWeight(kg - 1)} />
              <Text accessibilityLabel={`${kg} kilograms`} style={{ color: color.text, fontSize: 20, fontWeight: '800', minWidth: 72, textAlign: 'center' }}>{kg} kg</Text>
              <Step label="Raise weight by 1 kg" glyph="+" disabled={kg >= riderKgRange.max} onPress={() => onWeight(kg + 1)} />
            </View>
          </View>
          <View style={row}>
            <View style={{ flex: 1 }}>
              <P style={{ fontWeight: '700' }}>FTP {profile.ftp} W</P>
              <P dim style={{ fontSize: 14 }}>{ftpNote(profile)}</P>
            </View>
            <Button kind="secondary" label="Change" accessibilityLabel="Change FTP" style={{ paddingHorizontal: space.lg }} onPress={onEditFtp} />
          </View>
        </Panel>

        <Panel>
          <View style={row}>
            <H size="sub">Chain goal</H>
            <View style={row}>
              <Step label="Lower Chain goal" glyph="−" disabled={goal <= tuning.chainGoal.min} onPress={() => onChainGoal(goal - 1)} />
              <P>{goal} {goal === 1 ? 'day' : 'days'} a week</P>
              <Step label="Raise Chain goal" glyph="+" disabled={goal >= tuning.chainGoal.max} onPress={() => onChainGoal(goal + 1)} />
            </View>
          </View>
          <P dim>Meet it Monday to Sunday to keep your Chain. The week a Chain starts is free, and a higher goal counts from next week.</P>
        </Panel>

        <Panel>
          <Toggle label="Speed Trap sounds" on={profile.trapSounds} onPress={() => onTrapSounds({ trapSounds: !profile.trapSounds })}
            note="Hear a Speed Trap coming, and whether you cleared it. They mix with your music and stay quiet in Silent Mode." />
          {profile.trapSounds && <VolumeSlider value={profile.trapVolume} onDone={(trapVolume) => { onTrapSounds({ trapVolume }); void player.play('upcoming', trapVolume) }} />}
        </Panel>

        <Panel>
          <Toggle label="Braking prompts" on={profile.brakePrompts} onPress={() => onBraking({ brakePrompts: !profile.brakePrompts })}
            note="Show a countdown and “stop pedaling” before a Speed Trap. The road turns red from the same point." />
          <Toggle label="Brake only when I ease off" on={profile.brakeOnEase} onPress={() => onBraking({ brakeOnEase: !profile.brakeOnEase })}
            note="On a trainer: the brake waits until you drop below half your FTP. When off, it comes on by itself where the road turns red." />
        </Panel>

        <Panel>
          <Toggle label="Voice commands" on={profile.voiceCards} onPress={() => { void toggleVoice() }}
            note={voiceNote ?? `In a Race, say “play” and the card’s name. ${Platform.OS === 'web' ? 'Your browser may send audio to its maker.' : 'Audio stays on your phone.'}`} />
        </Panel>

        <Panel>
          <H size="sub">Race lap-time banner</H>
          <View style={wrap} accessibilityRole="radiogroup" accessibilityLabel="Race lap-time banner">
            {lapTimeOptions.map(({ value, label }) => {
              const checked = profile.lapTimeDisplay === value
              return (
                <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked }}
                  onPress={() => onLapTimeDisplay(value)}
                  style={[s.button, { paddingHorizontal: space.sm, borderWidth: 1.5, borderColor: checked ? color.primary : color.outline, backgroundColor: color.raised }]}>
                  <P>{checked ? '✓ ' : ''}{label}</P>
                </Pressable>
              )
            })}
          </View>
        </Panel>

        {Platform.OS === 'web' && <BackupPanel profile={profile} settled={settled} onRestored={onRestored} />}

        <Pressable accessibilityRole="button" accessibilityState={{ expanded: demoOpen }} onPress={() => setDemoOpen(!demoOpen)} style={{ minHeight: touch.minimum, justifyContent: 'center' }}>
          <Text style={{ color: color.secondary, fontSize: 14, fontWeight: '600' }}>{demoOpen ? '▾' : '▸'} Demo controls</Text>
        </Pressable>
        {demoOpen && (
          <Panel>
            <P dim>These apply to rides without a trainer.</P>
            <Toggle label="Short Training Ride" on={demo.short} onPress={() => onDemo({ short: !demo.short })} note="Each Challenge lasts 60 s and earns the Rep of the full Ride." />
            <Toggle label="Race at ×3 speed" on={demo.fastRace} onPress={() => onDemo({ fastRace: !demo.fastRace })} note="A lap takes about 3 minutes instead of 9. Not on Routes." />
            <P style={{ fontWeight: '700' }}>Who pedals a Training Ride</P>
            <View style={wrap}>
              {(Object.keys(riders) as Rider[]).map((option) => (
                <Button key={option} kind="secondary" label={`${option === demo.rider ? '✓ ' : ''}${riders[option]}`} onPress={() => onDemo({ rider: option })} />
              ))}
            </View>
            <P style={{ fontWeight: '700' }}>Save</P>
            <View style={wrap}>
              <Button kind="secondary" label="Next day" onPress={() => onDemoAction('nextDay')} />
              <Button kind="secondary" label="Skip 2 days" onPress={() => onDemoAction('skipDays')} />
              <Button kind="secondary" label="+5,000 Rep" onPress={() => onDemoAction('addRep')} />
              <Button kind="secondary" label="Reset save" onPress={() => onDemoAction('reset')} />
            </View>
          </Panel>
        )}
      </ScrollView>
    </View>
  )
}

const row = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm } as const
const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const
