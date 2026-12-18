import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { createSimulatedClock } from '../core/simulated-clock'
import type { TrainerConnectionState, TrainerTelemetry } from '../core/trainer-link'
import {
  createSimulatedTrainer,
  simulatedTrainerProfiles,
  type SimulatedTrainerProfile,
} from '../core/trainer-simulator'
import { color, radius, space, touch, type } from '../design/theme'
import { driveRideClock } from './ride-clock'

export const profileLabels = {
  perfect: 'Perfect',
  fading: 'Fading',
  'cadence-collapse': 'Cadence collapse',
  'disconnect-reconnect': 'Disconnect / reconnect',
} satisfies Record<SimulatedTrainerProfile, string>

export function TrainerButton({
  label,
  onPress,
  primary = false,
  selected,
  disabled = false,
}: {
  label: string
  onPress: () => void
  primary?: boolean
  selected?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.primary,
        selected && styles.selected,
        disabled && { opacity: 0.6 },
        pressed && (primary ? styles.primaryPressed : styles.pressed),
      ]}
    >
      <Text style={[styles.buttonLabel, primary && styles.primaryLabel]}>
        {selected ? '✓  ' : ''}
        {label}
      </Text>
    </Pressable>
  )
}

export function TrainerPreview({ onBack }: { onBack: () => void }) {
  const [profile, setProfile] = useState<SimulatedTrainerProfile>('perfect')

  return (
    <>
      <View style={styles.back}>
        <TrainerButton label="Back to home" onPress={onBack} />
      </View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          Simulated Trainer
        </Text>
        <Text style={styles.body}>Demo target and simulated readings. No bike required.</Text>
      </View>
      <TrainerSession key={profile} profile={profile} />
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Rider profile
      </Text>
      <Text style={styles.body}>Changing profiles disconnects the current session.</Text>
      <View style={styles.profiles}>
        {simulatedTrainerProfiles.map((option) => (
          <TrainerButton
            key={option}
            label={profileLabels[option]}
            selected={profile === option}
            onPress={() => setProfile(option)}
          />
        ))}
      </View>
    </>
  )
}

function TrainerSession({ profile }: { profile: SimulatedTrainerProfile }) {
  const [clock] = useState(createSimulatedClock)
  const [link] = useState(() => createSimulatedTrainer(clock, profile))
  const [active, setActive] = useState(false)
  const [started, setStarted] = useState(false)
  const [connection, setConnection] = useState<TrainerConnectionState>(link.getConnectionState)
  const [sample, setSample] = useState<TrainerTelemetry>()
  const [failed, setFailed] = useState(false)
  const [target, setTarget] = useState(150)

  useEffect(() => {
    link.setTargetWatts(target)
  }, [link, target])

  useEffect(() => {
    if (!active) return

    let cancelled = false
    const unsubscribeState = link.subscribeConnectionState((state) => {
      setConnection(state)
      if (state !== 'connected') setSample(undefined)
    })
    const unsubscribeTelemetry = link.subscribeTelemetry(setSample)

    async function connect() {
      try {
        const [device] = await link.scan()
        if (cancelled) return
        if (!device) throw new Error('Simulated Trainer unavailable')
        await link.connect(device.id)
        if (!cancelled) setStarted(true)
      } catch {
        if (cancelled) return
        setFailed(true)
        setActive(false)
      }
    }

    const stopClock = driveRideClock(clock, 1, () => undefined)
    void connect()
    return () => {
      cancelled = true
      stopClock()
      unsubscribeState()
      unsubscribeTelemetry()
      void link.disconnect()
    }
  }, [active, clock, link])

  function toggleConnection() {
    setFailed(false)
    setStarted(false)
    setConnection('disconnected')
    setSample(undefined)
    setActive(!active)
  }

  let status = 'Disconnected'
  if (failed) status = '⚠ Connection failed. Try connecting again.'
  else if (connection === 'connected') status = 'Connected'
  else if (active) status = started ? '⚠ Signal lost. Reconnecting automatically…' : 'Connecting…'

  return (
    <View style={styles.panel}>
      <Text
        accessibilityLiveRegion="polite"
        style={[
          styles.status,
          connection === 'connected' && styles.connected,
          active && started && connection !== 'connected' && styles.warning,
          failed && styles.error,
        ]}
      >
        {status}
      </Text>
      <View style={styles.readings}>
        <Reading label="Demo target" value={target} unit="W" />
        <Reading label="Power" value={sample?.powerWatts} unit="W" />
        <Reading label="Cadence" value={sample?.cadenceRpm} unit="rpm" />
      </View>
      <View style={styles.controls}>
        <TrainerButton label="−25 W target" onPress={() => setTarget((w) => Math.max(0, w - 25))} />
        <TrainerButton label="+25 W target" onPress={() => setTarget((w) => w + 25)} />
      </View>
      <TrainerButton primary label={active ? 'Disconnect' : 'Connect'} onPress={toggleConnection} />
    </View>
  )
}

function Reading({ label, value, unit }: { label: string; value?: number; unit: string }) {
  const spokenUnit = unit === 'W' ? 'watts' : 'revolutions per minute'
  return (
    <View
      accessible
      accessibilityLabel={
        value === undefined ? `${label}, unavailable` : `${label}, ${value} ${spokenUnit}`
      }
      style={styles.reading}
    >
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.value}>{value ?? '—'}</Text>
      <Text style={styles.caption}>{unit}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  back: { alignItems: 'flex-start' },
  heading: { gap: space.xs },
  title: { ...type.title, color: color.text },
  sectionTitle: { ...type.heading, color: color.text },
  body: { ...type.body, color: color.secondary },
  panel: {
    backgroundColor: color.panel,
    borderRadius: radius.panel,
    padding: space.lg,
    gap: space.md,
  },
  status: { ...type.action, color: color.secondary },
  connected: { color: color.connected },
  warning: { color: color.warning },
  error: { color: color.error },
  profiles: { gap: space.sm },
  readings: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  reading: { flexGrow: 1, minWidth: 76, gap: space.xs },
  caption: { ...type.caption, color: color.secondary },
  value: { ...type.title, color: color.text, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: {
    minHeight: touch.minimum,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: color.raised,
    borderWidth: 1,
    borderColor: color.outline,
  },
  buttonLabel: { ...type.action, color: color.text, textAlign: 'center' },
  selected: { borderColor: color.primary },
  pressed: { borderColor: color.focus, backgroundColor: color.panel },
  primary: { backgroundColor: color.primary, borderColor: color.primary },
  primaryLabel: { color: color.onPrimary },
  primaryPressed: { backgroundColor: color.pressed },
})
