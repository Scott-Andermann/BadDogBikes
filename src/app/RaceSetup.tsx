import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { color, regions, space } from '../design/theme'
import { layouts, type TrackId } from '../race/layouts'
import { track } from '../race/trackProgress'
import { enableVoice } from '../voice/useVoiceCards'
import { P, Panel } from './ui'

export type RaceChoice = { track: TrackId; laps: number; voice: boolean; clock: 1 | 3; onTrainer: boolean }

const lapChoices = [1, 2, 3, 5]
export const trackLook: Record<TrackId, { name: string; accent: string }> = { furnace: regions.Threshold, 'blue-hour': regions.Endurance, 'violet-heights': regions['VO2 Max'] }

export function RaceSetup({ choice, onChange }: { choice: RaceChoice; onChange: (change: Partial<RaceChoice>) => void }) {
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const minutes = Math.round((choice.laps * layouts[choice.track].lapMeters) / track.metersPerSecond / 60)

  const toggleVoice = async () => {
    if (choice.voice) { onChange({ voice: false }); return }
    const works = await enableVoice()
    onChange({ voice: works })
    setVoiceNote(works ? null : 'Voice isn’t available here. Tap your cards instead.')
  }

  return (
    <Panel>
      <View accessibilityRole="radiogroup" accessibilityLabel="Track" style={{ flexDirection: 'row', gap: space.sm }}>
        {(Object.keys(trackLook) as TrackId[]).map((id) => (
          <Option key={id} label={trackLook[id].name} tint={trackLook[id].accent} chosen={id === choice.track} onPress={() => onChange({ track: id })} />
        ))}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Laps" style={{ flexDirection: 'row', gap: space.sm }}>
        {lapChoices.map((laps) => <Option key={laps} label={`${laps} lap${laps === 1 ? '' : 's'}`} tint={color.text} chosen={laps === choice.laps} onPress={() => onChange({ laps })} />)}
      </View>
      <Toggle label="Voice cards" on={choice.voice} onPress={toggleVoice}
        note={voiceNote ?? `Say “play” and the card’s name. ${Platform.OS === 'web' ? 'Your browser may send audio to its maker.' : 'Audio stays on your phone.'}`} />
      <Toggle label="Demo: ×3 clock" on={choice.clock === 3} onPress={() => onChange({ clock: choice.clock === 3 ? 1 : 3 })} note="A lap takes about 3 minutes instead of 9." />
      <P dim>Estimated time · {Math.round(minutes / choice.clock)} min</P>
    </Panel>
  )
}

const Option = ({ label, tint, chosen, onPress }: { label: string; tint: string; chosen: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="radio" accessibilityState={{ checked: chosen }} onPress={onPress}
    style={{ flex: 1, minHeight: 52, borderRadius: 12, borderWidth: 2, borderColor: chosen ? color.primary : color.raised, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center', padding: space.xs }}>
    <Text style={{ color: tint, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{label}</Text>
  </Pressable>
)

const Toggle = ({ label, note, on, onPress }: { label: string; note: string; on: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
    <View style={{ flex: 1 }}>
      <P style={{ fontWeight: '700' }}>{label}</P>
      <P dim style={{ fontSize: 13 }}>{note}</P>
    </View>
    <Text style={{ color: on ? color.connected : color.secondary, fontWeight: '800', fontSize: 16 }}>{on ? '✓ On' : 'Off'}</Text>
  </Pressable>
)
