import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Sensors, SensorsState } from '../ble/sensors'
import type { BluetoothTrainer } from '../ble/trainer'
import type { TrainerTelemetry } from '../core/trainer-link'

/** A trainer not heard from for this long has no reading to show. */
const staleMs = 3000

export const useSensors = (sensors: Sensors): SensorsState =>
  useSyncExternalStore(sensors.subscribe, sensors.getState, sensors.getState)

/**
 * The trainer's latest reading and the heart rate. A reading ages from when it arrived here: its own timestamp is on
 * whatever clock the ride on screen gave the trainer.
 */
export function useLiveReadings(link: BluetoothTrainer | null) {
  const [heard, setHeard] = useState<{ sample: TrainerTelemetry; atMs: number }>()
  const [heartRate, setHeartRate] = useState<number>()

  useEffect(() => {
    if (!link) return
    const unsubscribe = link.subscribeTelemetry((sample) => setHeard({ sample, atMs: Date.now() }))
    const expiry = setInterval(() => {
      setHeartRate(link.getHeartRate())
      setHeard((latest) => (latest && Date.now() - latest.atMs <= staleMs ? latest : undefined))
    }, 1000)
    return () => {
      unsubscribe()
      clearInterval(expiry)
    }
  }, [link])

  return { sample: heard?.sample, heartRate }
}
