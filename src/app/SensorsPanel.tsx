import { Text, View } from 'react-native'
import type { BluetoothIssue } from '../ble/bluetooth-support'
import type { Sensors } from '../ble/sensors'
import { color, space } from '../design/theme'
import { padsAllowed } from './pads'
import { Button, H, P, Panel } from './ui'
import { useLiveReadings, useSensors } from './useSensors'

/**
 * Finds, connects and shows the trainer and heart rate strap. A Race has no use for "Disconnect trainer": it could only
 * stop until another is connected, which "Change" does.
 */
export function SensorsPanel({ sensors, inRace }: { sensors: Sensors; inRace?: boolean }) {
  const { connection, trainer, strap, devices, kind, busy, error, issue } = useSensors(sensors)
  const { link } = sensors
  const { sample, heartRate } = useLiveReadings(link)

  const problem = issue && (
    <View accessibilityRole="alert" style={{ gap: space.xs }}>
      <P style={{ color: color.warning, fontWeight: '800' }}>{bluetoothIssues[issue].title}</P>
      <P>{bluetoothIssues[issue].fix}</P>
    </View>
  )

  if (!link) {
    return (
      <Panel>
        <H size="sub">Devices</H>
        {problem || <P dim>Trainers and heart rate straps connect in the iOS and Android apps.</P>}
      </Panel>
    )
  }

  const connected = connection === 'connected'
  const trainerNote = connected
    ? sample
      ? `${sample.powerWatts} W, ${Math.round(sample.cadenceRpm)} rpm`
      : 'Connected'
    : connection === 'connecting'
      ? 'Connecting…'
      : trainer
        ? 'Not connected. Wake it up to reconnect.'
        : 'Not connected'
  const found = devices.length > 0 && (
    <View style={{ gap: space.sm }}>
      {devices.map((device) => (
        <Button
          key={device.id}
          kind="secondary"
          label={device.name}
          disabled={busy}
          onPress={() => {
            void sensors.choose(device)
          }}
        />
      ))}
    </View>
  )
  const scanning = busy && <P dim>Waiting for Bluetooth…</P>

  return (
    <Panel>
      <H size="sub">Devices</H>
      {problem}
      <DeviceRow name={trainer?.name ?? 'Trainer'} note={trainerNote} on={connected}>
        <Button
          kind="secondary"
          style={action}
          disabled={busy}
          label={trainer ? 'Change' : 'Scan'}
          accessibilityLabel={trainer ? 'Change trainer' : 'Scan for trainers'}
          onPress={() => {
            void sensors.scan('trainer')
          }}
        />
      </DeviceRow>
      {connected && !inRace && (
        <Button
          kind="secondary"
          label="Disconnect trainer"
          disabled={busy}
          onPress={() => {
            void sensors.disconnectTrainer()
          }}
        />
      )}
      {sensors.picker && (
        <Button
          kind="secondary"
          label="My trainer isn't listed"
          disabled={busy}
          onPress={() => {
            void sensors.scan('trainer', { all: true })
          }}
        />
      )}
      {kind === 'trainer' && (
        <>
          {scanning}
          {found}
        </>
      )}
      <DeviceRow
        name={strap?.name ?? 'Heart rate strap'}
        note={strap ? `${heartRate ?? '—'} bpm` : 'Not connected'}
        on={strap !== null}
      >
        {strap ? (
          <Button
            kind="secondary"
            style={action}
            label="Disconnect"
            accessibilityLabel="Disconnect heart rate strap"
            disabled={busy}
            onPress={() => {
              void sensors.disconnectStrap()
            }}
          />
        ) : (
          <Button
            kind="secondary"
            style={action}
            label="Scan"
            accessibilityLabel="Scan for heart rate straps"
            disabled={busy}
            onPress={() => {
              void sensors.scan('heartRate')
            }}
          />
        )}
      </DeviceRow>
      {kind === 'heartRate' && (
        <>
          {scanning}
          {found}
        </>
      )}
      {error && (
        <View accessibilityLiveRegion="polite">
          <P style={{ color: color.error }}>{error}</P>
        </View>
      )}
    </Panel>
  )
}

const onPads = padsAllowed ? ' The on-screen pads work here.' : ''

/** What is wrong and what to do about it. Only a browser reports these. */
const bluetoothIssues: Record<BluetoothIssue, { title: string; fix: string }> = {
  browser: {
    title: 'This browser can’t connect to trainers or heart rate straps',
    fix: `Use Chrome on a computer.${onPads}`,
  },
  insecure: {
    title: 'Bluetooth needs a secure page',
    fix: `Open the app from its https:// address, or from localhost, in Chrome on a computer.${onPads}`,
  },
  apple: {
    title: 'Trainers connect in the Bad Dog Bikes app on iPhone and iPad',
    fix: padsAllowed ? onPads.trim() : 'Open the app there, or use Chrome on a computer.',
  },
  unavailable: {
    title: 'Chrome can’t use Bluetooth right now',
    fix: 'Turn Bluetooth on. If it is on already, allow Bluetooth for this site (the icon left of the address) and for Chrome in your computer’s privacy settings.',
  },
  off: { title: 'Bluetooth is off or missing', fix: 'Turn Bluetooth on, then scan again.' },
  blocked: {
    title: 'Bluetooth is blocked',
    fix: 'Allow Bluetooth for this site (the icon left of the address) and for Chrome in your computer’s privacy settings, then scan again.',
  },
}

const action = { paddingHorizontal: space.lg }

const DeviceRow = ({
  name,
  note,
  on,
  children,
}: {
  name: string
  note: string
  on: boolean
  children: React.ReactNode
}) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
    <View style={{ flex: 1 }}>
      <P style={{ fontWeight: '700' }}>{name}</P>
      <Text style={{ color: on ? color.connected : color.secondary, fontSize: 14 }}>{note}</Text>
    </View>
    {children}
  </View>
)
