import { ScrollView, View } from 'react-native'
import type { PairedTrainer, Sensors } from '../ble/sensors'
import { color, space } from '../design/theme'
import { padsAllowed } from './pads'
import { SensorsPanel } from './SensorsPanel'
import { Button, P, ScreenHeader, s } from './ui'
import { useSensors } from './useSensors'

/** Shown when a ride is about to start without a trainer. */
export function ConnectScreen({
  sensors,
  startLabel,
  onBack,
  onStart,
}: {
  sensors: Sensors
  startLabel: string
  onBack: () => void
  /** Null rides on the on-screen pads, which only some builds have. */
  onStart: (trainer: PairedTrainer | null) => void
}) {
  const { connection } = useSensors(sensors)
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <ScreenHeader title="Connect trainer" onBack={onBack} />
      <ScrollView contentContainerStyle={s.page}>
        {!padsAllowed && <P>You need a smart trainer to ride.</P>}
        <SensorsPanel sensors={sensors} />
      </ScrollView>
      <View style={[s.page, { gap: space.sm }]}>
        {padsAllowed && (
          <Button kind="secondary" label="Use on-screen pads" onPress={() => onStart(null)} />
        )}
        {/* With no Bluetooth at all, this could never be enabled. */}
        {(sensors.available || padsAllowed) && (
          <Button
            label={startLabel}
            disabled={connection !== 'connected'}
            onPress={() => {
              const trainer = sensors.trainer()
              if (trainer) onStart(trainer)
            }}
          />
        )}
      </View>
    </View>
  )
}
