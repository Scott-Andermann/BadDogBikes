// The menu over a paused Race. Resume and Quit Race stay put; the rest scrolls under them.
import { ScrollView, View } from 'react-native'
import type { Sensors } from '../ble/sensors'
import { color, space } from '../design/theme'
import { DifficultySlider } from './DifficultySlider'
import { RaceSettings, type RaceSettingsValues } from './RaceSettings'
import { webKey } from './RideHud'
import { SensorsPanel } from './SensorsPanel'
import { Button, H, P, Panel } from './ui'

export function PauseMenu({
  settings,
  onSettings,
  sensors,
  onTrainer,
  connected,
  trainerError,
  cards,
  difficulty,
  locked,
  onDifficulty,
  confirmingQuit,
  onConfirmQuit,
  onResume,
  onQuit,
}: {
  settings: RaceSettingsValues
  onSettings: (change: Partial<RaceSettingsValues>) => void
  sensors: Sensors
  /** False on the on-screen pads. */
  onTrainer: boolean
  connected: boolean
  trainerError: string | null | undefined
  cards: boolean
  difficulty: number
  locked: boolean
  onDifficulty: (level: number) => void
  confirmingQuit: boolean
  onConfirmQuit: (confirming: boolean) => void
  onResume: () => void
  onQuit: () => void
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: space.sm,
        right: space.sm,
        bottom: space.sm,
        maxHeight: '85%',
        borderRadius: 18,
        backgroundColor: color.background,
        overflow: 'hidden',
      }}
    >
      <View style={{ padding: space.md, gap: space.sm }}>
        <H>{confirmingQuit ? 'Quit the Race?' : connected ? 'Paused' : 'Trainer disconnected'}</H>
        <P dim>
          {confirmingQuit
            ? 'You keep your riding Rep, but the Race is not finished.'
            : connected
              ? 'The Race waits for you.'
              : trainerError || 'Your Race is safe. Resume when the trainer is back.'}
        </P>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {confirmingQuit ? (
            <>
              <Button
                label={`Cancel${webKey('Esc')}`}
                onPress={() => onConfirmQuit(false)}
                style={half}
              />
              <Button kind="secondary" label="Quit Race" onPress={onQuit} style={half} />
            </>
          ) : (
            <>
              <Button
                label={`Resume${webKey('Esc')}`}
                disabled={!connected}
                onPress={onResume}
                style={half}
              />
              <Button
                kind="secondary"
                label="Quit Race"
                onPress={() => onConfirmQuit(true)}
                style={half}
              />
            </>
          )}
        </View>
      </View>
      {!confirmingQuit && (
        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ padding: space.md, paddingTop: 0, gap: space.sm }}
        >
          <Panel>
            <H size="sub">Difficulty</H>
            {locked ? (
              <P>Difficulty {difficulty} is locked for the last minute of the Race.</P>
            ) : (
              <View style={{ flexDirection: 'row' }}>
                <DifficultySlider value={difficulty} onChange={onDifficulty} />
              </View>
            )}
          </Panel>
          {onTrainer ? (
            <SensorsPanel sensors={sensors} inRace />
          ) : (
            <Panel>
              <H size="sub">Devices</H>
              <P dim>You are riding on the on-screen pads.</P>
            </Panel>
          )}
          <RaceSettings
            profile={settings}
            onChange={onSettings}
            brakeOnEase={onTrainer}
            voice={cards}
          />
        </ScrollView>
      )}
    </View>
  )
}

const half = { flex: 1, paddingHorizontal: space.sm }
