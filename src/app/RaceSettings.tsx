// The settings a rider can change during a Race, shown in Settings and in the pause menu.
import { useEffect, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { color, space } from '../design/theme'
import { enableVoice } from '../voice/useVoiceCards'
import type { Profile } from './profile'
import { VolumeSlider } from './TrapSoundControls'
import { createTrapSoundPlayer } from './trapSoundPlayer'
import { H, P, Panel, s, Toggle } from './ui'

export type RaceSettingsValues = Pick<
  Profile,
  'trapSounds' | 'trapVolume' | 'brakePrompts' | 'brakeOnEase' | 'voiceCards' | 'lapTimeDisplay'
>

const lapTimeOptions = [
  { value: 'all', label: 'Every lap' },
  { value: 'personalBest', label: 'Personal bests only' },
  { value: 'off', label: 'Off' },
] as const

export function RaceSettings({
  profile,
  onChange,
  brakeOnEase = true,
  voice = true,
}: {
  profile: RaceSettingsValues
  onChange: (change: Partial<RaceSettingsValues>) => void
  brakeOnEase?: boolean
  voice?: boolean
}) {
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const [player] = useState(createTrapSoundPlayer)
  useEffect(() => player.stop, [])

  const toggleVoice = async () => {
    if (profile.voiceCards) {
      onChange({ voiceCards: false })
      return
    }
    const works = await enableVoice()
    if (works) onChange({ voiceCards: true })
    setVoiceNote(works ? null : 'Voice isn’t available here. Tap your cards instead.')
  }

  return (
    <>
      <Panel>
        <Toggle
          label="Speed Trap sounds"
          on={profile.trapSounds}
          onPress={() => onChange({ trapSounds: !profile.trapSounds })}
          note="Hear a Speed Trap coming, and whether you cleared it. They mix with your music and stay quiet in Silent Mode."
        />
        {profile.trapSounds && (
          <VolumeSlider
            value={profile.trapVolume}
            onDone={(trapVolume) => {
              onChange({ trapVolume })
              void player.play('upcoming', trapVolume)
            }}
          />
        )}
      </Panel>

      <Panel>
        <Toggle
          label="Braking prompts"
          on={profile.brakePrompts}
          onPress={() => onChange({ brakePrompts: !profile.brakePrompts })}
          note="Show a countdown and “stop pedaling” before a Speed Trap. The road turns red from the same point."
        />
        {brakeOnEase && (
          <Toggle
            label="Brake only when I ease off"
            on={profile.brakeOnEase}
            onPress={() => onChange({ brakeOnEase: !profile.brakeOnEase })}
            note="On a trainer: the brake waits until you drop below half your FTP. When off, it comes on by itself where the road turns red."
          />
        )}
      </Panel>

      {voice && (
        <Panel>
          <Toggle
            label="Voice commands"
            on={profile.voiceCards}
            onPress={() => {
              void toggleVoice()
            }}
            note={
              voiceNote ??
              `In a Race, say “play” and the card’s name. ${Platform.OS === 'web' ? 'Your browser may send audio to its maker.' : 'Audio stays on your phone.'}`
            }
          />
        </Panel>
      )}

      <Panel>
        <H size="sub">Race lap-time banner</H>
        <View style={wrap} accessibilityRole="radiogroup" accessibilityLabel="Race lap-time banner">
          {lapTimeOptions.map(({ value, label }) => {
            const checked = profile.lapTimeDisplay === value
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                onPress={() => onChange({ lapTimeDisplay: value })}
                style={[
                  s.button,
                  {
                    paddingHorizontal: space.sm,
                    borderWidth: 1.5,
                    borderColor: checked ? color.primary : color.outline,
                    backgroundColor: color.raised,
                  },
                ]}
              >
                <P>
                  {checked ? '✓ ' : ''}
                  {label}
                </P>
              </Pressable>
            )
          })}
        </View>
      </Panel>
    </>
  )
}

const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const
