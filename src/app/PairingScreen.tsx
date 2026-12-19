import { useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import type { TrainerDevice, TrainerTelemetry } from '../core/trainer-link'
import { color, space } from '../design/theme'
import { createTrainerRadio } from '../ble/radio'
import { createBluetoothTrainer, type BluetoothTrainer, type SensorKind } from '../ble/trainer'
import { loadRememberedTrainer, rememberTrainer } from './storage'
import { Button, H, P, Panel } from './ui'

export type PairedTrainer = {
  link: BluetoothTrainer
  disconnect(): Promise<void>
}

export function PairingScreen({
  onBack,
  onStart,
  startLabel = 'Start Ride',
}: {
  onBack: () => void
  onStart: (trainer: PairedTrainer) => void
  startLabel?: string
}) {
  const [radio] = useState(createTrainerRadio)
  const [link] = useState(() => radio && createBluetoothTrainer(radio))
  const [selected, setSelected] = useState<TrainerDevice>()
  const [devices, setDevices] = useState<readonly TrainerDevice[]>([])
  const [kind, setKind] = useState<SensorKind>('trainer')
  const [sample, setSample] = useState<TrainerTelemetry>()
  const [hr, setHr] = useState<number>()
  const [strapName, setStrapName] = useState<string>()
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState<string>()
  const [connection, setConnection] = useState('disconnected')
  const mounted = useRef(false)
  const handedOff = useRef(false)
  const operation = useRef<AbortController>(null)
  const strap = useRef<{ abort: AbortController; close?: () => Promise<void> }>(null)

  function disconnectStrap() {
    const session = strap.current
    strap.current = null
    session?.abort.abort()
    link?.setHeartRate()
    return session?.close?.() ?? Promise.resolve()
  }

  async function disconnect() {
    operation.current?.abort()
    await Promise.all([disconnectStrap(), link?.disconnect()])
  }

  async function connectTrainer(device: TrainerDevice, remembered = false) {
    if (!link || !mounted.current) return
    setSelected(device)
    setSample(undefined)
    setMessage(undefined)
    setBusy(true)
    try {
      await link.connect(device.id, remembered)
      if (!remembered && mounted.current) await rememberTrainer(device)
    } catch (error) {
      if (mounted.current)
        setMessage(error instanceof Error ? error.message : 'Trainer connection failed.')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  useEffect(() => {
    if (!link) return
    mounted.current = true
    const unsubscribeState = link.subscribeConnectionState((state) => {
      setConnection(state)
      setMessage(undefined)
      if (state !== 'connected') setSample(undefined)
    })
    const unsubscribeSample = link.subscribeTelemetry(setSample)
    void loadRememberedTrainer().then((saved) => {
      if (!mounted.current) return
      if (saved) void connectTrainer(saved, true)
      else setBusy(false)
    })
    const expiry = setInterval(() => {
      setHr(link.getHeartRate())
      setSample((latest) =>
        latest && Date.now() - latest.timestampMs <= 3000 ? latest : undefined,
      )
    }, 1000)
    return () => {
      mounted.current = false
      unsubscribeState()
      unsubscribeSample()
      clearInterval(expiry)
      if (!handedOff.current) void disconnect()
    }
  }, [link])

  async function scan(next: SensorKind) {
    if (!radio || !link || operation.current) return
    const abort = new AbortController()
    operation.current = abort
    setKind(next)
    setBusy(true)
    setDevices([])
    setMessage(undefined)
    try {
      if (next === 'trainer') await link.disconnect()
      const found = await radio.scan(next, abort.signal)
      if (mounted.current) {
        setDevices(found)
        if (!found.length)
          setMessage(
            next === 'trainer'
              ? 'No devices found. Wake your trainer and scan again.'
              : 'No heart rate straps found. Put on your strap and scan again.',
          )
      }
    } catch (error) {
      if (mounted.current)
        setMessage(error instanceof Error ? error.message : 'Bluetooth scan failed.')
    } finally {
      operation.current = null
      if (mounted.current) setBusy(false)
    }
  }

  async function connectStrap(device: TrainerDevice) {
    if (!radio || !link) return
    setBusy(true)
    setMessage(undefined)
    const session: NonNullable<typeof strap.current> = { abort: new AbortController() }
    const previous = disconnectStrap()
    strap.current = session
    setStrapName(undefined)
    setHr(undefined)
    try {
      await previous
      session.close = await radio.openHeartRate(device.id, session.abort.signal, {
        data(bpm) {
          if (strap.current !== session) return
          link.setHeartRate(bpm)
          if (mounted.current) setHr(bpm)
        },
        lost(error) {
          if (strap.current !== session) return
          void disconnectStrap()
          if (mounted.current) {
            setStrapName(undefined)
            setHr(undefined)
            setMessage(error.message)
          }
        },
      })
      if (strap.current !== session) await session.close()
      else if (mounted.current) setStrapName(device.name)
    } catch (error) {
      if (strap.current === session) await disconnectStrap()
      if (mounted.current)
        setMessage(error instanceof Error ? error.message : 'Heart rate strap connection failed.')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  function start() {
    if (!link || link.getConnectionState() !== 'connected' || handedOff.current) return
    handedOff.current = true
    onStart({ link, disconnect })
  }

  const connected = connection === 'connected'
  const error = message ?? link?.getError()
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.background }}
      contentContainerStyle={{ padding: space.lg, gap: space.md }}
    >
      <Button kind="secondary" label="Back" onPress={onBack} />
      <H>Pair sensors</H>
      {!link ? (
        <P>Trainer Bluetooth is available in the iOS and Android apps.</P>
      ) : (
        <>
          <Panel>
            <H>Trainer</H>
            <P>
              {connection === 'connecting'
                ? `Connecting to ${selected?.name ?? 'trainer'}…`
                : connected
                  ? selected?.name
                  : selected
                    ? `${selected.name} · Disconnected`
                    : 'Choose your smart trainer.'}
            </P>
            {connected && (
              <P>
                Power {sample?.powerWatts ?? '—'} W · Cadence {sample?.cadenceRpm ?? '—'} rpm
              </P>
            )}
            <Button
              kind="secondary"
              label={connected ? 'Change trainer' : 'Scan for trainers'}
              disabled={busy}
              onPress={() => {
                void scan('trainer')
              }}
            />
          </Panel>
          <Panel>
            <H>Heart rate strap</H>
            <P>
              {strapName
                ? `${strapName} · ${hr ?? '—'} bpm`
                : 'Optional · heart rate is display only.'}
            </P>
            <Button
              kind="secondary"
              label={strapName ? 'Change strap' : 'Scan for heart rate straps'}
              disabled={busy}
              onPress={() => {
                void scan('heartRate')
              }}
            />
            {strapName && (
              <Button
                kind="secondary"
                label="Disconnect strap"
                disabled={busy}
                onPress={() => {
                  void disconnectStrap()
                  setStrapName(undefined)
                  setHr(undefined)
                }}
              />
            )}
          </Panel>
          {error && (
            <View accessibilityLiveRegion="polite">
              <P>{error}</P>
            </View>
          )}
          {busy && connection !== 'connecting' && <P dim>Waiting for Bluetooth…</P>}
          <View style={{ gap: space.sm }}>
            {devices.map((device) => (
              <Button
                key={device.id}
                kind="secondary"
                label={device.name}
                disabled={busy || (kind === 'trainer' && connected)}
                onPress={() => {
                  if (kind === 'trainer') void connectTrainer(device)
                  else void connectStrap(device)
                }}
              />
            ))}
          </View>
          <Button label={startLabel} disabled={!connected || busy} onPress={start} />
        </>
      )}
    </ScrollView>
  )
}
