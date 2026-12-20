import { useSyncExternalStore } from 'react'
import type { Sensors, SensorsState } from '../ble/sensors'

export const useSensors = (sensors: Sensors): SensorsState =>
  useSyncExternalStore(sensors.subscribe, sensors.getState, sensors.getState)
