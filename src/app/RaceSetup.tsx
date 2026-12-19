import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { color, regions, space } from '../design/theme'
import { layouts, type TrackId } from '../race/layouts'
import { track } from '../race/trackProgress'
import { enableVoice } from '../voice/useVoiceCards'
import { Button, H, P, Panel } from './ui'

export type RaceChoice = { track: TrackId; laps: number; voice: boolean; clock: 1 | 3; onTrainer: boolean }

const lapChoices = [1, 2, 3, 5]
export const trackLook: Record<TrackId, { name: string; accent: string }> = { furnace: regions.Threshold, 'blue-hour': regions.Endurance, 'violet-heights': regions['VO2 Max'] }

/** Picks a track and a number of laps. A Race is never set by time. */
export function RaceSetup({ onRace }: { onRace: (choice: RaceChoice) => void }) {
  const [choice, setChoice] = useState<RaceChoice>({ track: 'furnace', laps: 3, voice: false, clock: 1, onTrainer: false })
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const set = (change: Partial<RaceChoice>) => setChoice((c) => ({ ...c, ...change }))
  const minutes = Math.round((choice.laps * layouts[choice.track].lapMeters) / track.metersPerSecond / 60)

  const toggleVoice = async () => {
    if (choice.voice) { set({ voice: false }); return }
    const works = await enableVoice()
    set({ voice: works })
    setVoiceNote(works ? null : 'Voice isn’t available here. Tap your cards instead.')
  }

  return (
    <Panel>
      <H size="sub">Race</H>
      <P dim>First across the line, against three rivals. No target: sit on a wheel to save about a quarter of your watts, and ride above FTP to earn cards.</P>
      <View accessibilityRole="radiogroup" accessibilityLabel="Track" style={{ flexDirection: 'row', gap: space.sm }}>
        {(Object.keys(trackLook) as TrackId[]).map((id) => (
          <Option key={id} label={trackLook[id].name} tint={trackLook[id].accent} chosen={id === choice.track} onPress={() => set({ track: id })} />
        ))}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Laps" style={{ flexDirection: 'row', gap: space.sm }}>
        {lapChoices.map((laps) => <Option key={laps} label={`${laps} lap${laps === 1 ? '' : 's'}`} tint={color.text} chosen={laps === choice.laps} onPress={() => set({ laps })} />)}
      </View>
      <Toggle label="Voice cards" on={choice.voice} onPress={toggleVoice}
        note={voiceNote ?? `Say “play” and the card’s name. ${Platform.OS === 'web' ? 'Your browser may send audio to its maker.' : 'Audio stays on your phone.'}`} />
      <Toggle label="Demo: ×3 clock" on={choice.clock === 3} onPress={() => set({ clock: choice.clock === 3 ? 1 : 3 })} note="A lap takes about 3 minutes instead of 9." />
      <Button label={`Race · ${choice.laps} lap${choice.laps === 1 ? '' : 's'} · ≈${Math.round(minutes / choice.clock)} min`} onPress={() => onRace(choice)} />
      <Button kind="secondary" label={`Race with Bluetooth trainer · ≈${minutes} min`} onPress={() => onRace({ ...choice, clock: 1, onTrainer: true })} />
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
