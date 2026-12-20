import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import type { RaceTrackId } from '../race/protocol'
import { enableVoice } from '../voice/useVoiceCards'
import { raceCourse, raceMinutes, routeCourses, trackCourses, type RaceCourse } from './raceCourse'
import { Button, H, P, Panel } from './ui'

export type RaceChoice = { track: RaceTrackId; laps: number; voice: boolean; clock: 1 | 3; onTrainer: boolean }

/** Picks a track and a number of laps. A Race is never set by time. */
export function RaceSetup({ rider, onRace }: { rider: { ftp: number; riderKg: number }; onRace: (choice: RaceChoice) => void }) {
  const [choice, setChoice] = useState<RaceChoice>({ track: 'furnace', laps: 3, voice: false, clock: 1, onTrainer: false })
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const set = (change: Partial<RaceChoice>) => setChoice((c) => ({ ...c, ...change }))
  const course = raceCourse(choice.track)
  const minutes = raceMinutes(course, choice.laps, rider)
  // Keeps the number of laps when the new course offers it. Braking points need real time, so a Route has no ×3 clock.
  const pick = (next: RaceCourse) => set({
    track: next.id,
    laps: next.lapChoices.includes(choice.laps) ? choice.laps : next.lapChoices[0]!,
    clock: next.route ? 1 : choice.clock,
  })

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
        {trackCourses.map((c) => <Option key={c.id} label={c.name} tint={c.accent} chosen={c.id === choice.track} onPress={() => pick(c)} />)}
      </View>
      {routeCourses.length > 0 && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Route" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {routeCourses.map((c) => <Option key={c.id} label={c.name} tint={c.accent} chosen={c.id === choice.track} onPress={() => pick(c)} />)}
        </View>
      )}
      {course.route && <P dim>Hills and Speed Traps count for everyone. Too fast into a corner adds seconds, so first across the line can still lose.</P>}
      <View accessibilityRole="radiogroup" accessibilityLabel="Laps" style={{ flexDirection: 'row', gap: space.sm }}>
        {course.lapChoices.map((laps) => <Option key={laps} label={`${laps} lap${laps === 1 ? '' : 's'}`} tint={color.text} chosen={laps === choice.laps} onPress={() => set({ laps })} />)}
      </View>
      <Toggle label="Voice cards" on={choice.voice} onPress={toggleVoice}
        note={voiceNote ?? `Say “play” and the card’s name. ${Platform.OS === 'web' ? 'Your browser may send audio to its maker.' : 'Audio stays on your phone.'}`} />
      {!course.route && <Toggle label="Demo: ×3 clock" on={choice.clock === 3} onPress={() => set({ clock: choice.clock === 3 ? 1 : 3 })} note="A lap takes about 3 minutes instead of 9." />}
      <Button label={`Race · ${choice.laps} lap${choice.laps === 1 ? '' : 's'} · ≈${Math.max(1, Math.round(minutes / choice.clock))} min`} onPress={() => onRace(choice)} />
      <Button kind="secondary" label={`Race with Bluetooth trainer · ≈${Math.max(1, Math.round(minutes))} min`} onPress={() => onRace({ ...choice, clock: 1, onTrainer: true })} />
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
