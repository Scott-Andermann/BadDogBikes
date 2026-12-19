import { fromByteArray, toByteArray } from 'base64-js'
import { PermissionsAndroid, Platform } from 'react-native'
import { BleManager, State, type Device, type Subscription } from 'react-native-ble-plx'
import { parseHeartRateMeasurement } from '../core/ftms'
import type { TrainerDevice } from '../core/trainer-link'
import { UnsupportedTrainerError, type TrainerRadio } from './trainer'

const uuid = (id: string) => `0000${id}-0000-1000-8000-00805f9b34fb`
const ftms = uuid('1826')
const bikeData = uuid('2ad2')
const controlPoint = uuid('2ad9')
const feature = uuid('2acc')
const heartRate = uuid('180d')
const measurement = uuid('2a37')

let manager: BleManager | undefined

async function poweredRadio() {
  if (Platform.OS === 'android') {
    const { PERMISSIONS, RESULTS } = PermissionsAndroid
    const permissions =
      Number(Platform.Version) >= 31
        ? [PERMISSIONS.BLUETOOTH_SCAN, PERMISSIONS.BLUETOOTH_CONNECT]
        : [PERMISSIONS.ACCESS_FINE_LOCATION]
    const results = await PermissionsAndroid.requestMultiple(permissions)
    if (permissions.some((permission) => results[permission] !== RESULTS.GRANTED)) {
      throw new Error('Allow Bluetooth permissions in Settings to pair your sensors.')
    }
  }
  const ble = (manager ??= new BleManager())
  if ((await ble.state()) === State.PoweredOn) return ble
  return new Promise<BleManager>((resolve, reject) => {
    const timer = setTimeout(() => {
      state.remove()
      reject(new Error('Turn on Bluetooth in Settings, then try again.'))
    }, 5000)
    const state = ble.onStateChange((value) => {
      if (value !== State.PoweredOn && value !== State.Unauthorized && value !== State.Unsupported)
        return
      clearTimeout(timer)
      state.remove()
      if (value === State.PoweredOn) resolve(ble)
      else reject(new Error('Bluetooth is unavailable. Check Bluetooth permissions in Settings.'))
    }, true)
  })
}

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Bluetooth operation cancelled.')
}

async function openDevice(
  id: string,
  signal: AbortSignal,
  lost: (error: Error) => void,
  setup: (
    device: Device,
    watch: (sub: Subscription) => void,
    onError: (error: Error) => void,
  ) => Promise<void>,
) {
  const ble = await poweredRadio()
  checkCancelled(signal)
  const subscriptions: Subscription[] = []
  let closing: Promise<void> | undefined
  let ready = false
  let setupError: Error | undefined

  function close() {
    if (!closing) {
      signal.removeEventListener('abort', abort)
      subscriptions.splice(0).forEach((sub) => sub.remove())
      closing = ble.cancelDeviceConnection(id).then(
        () => {},
        () => {},
      )
    }
    return closing
  }
  function abort() {
    void close()
  }
  function onError(error: Error) {
    if (closing) return
    if (ready) lost(error)
    else setupError = error
  }

  signal.addEventListener('abort', abort, { once: true })
  const timeout = setTimeout(abort, 12000)
  try {
    const connected = await ble.connectToDevice(id, { timeout: 8000, autoConnect: false })
    checkCancelled(signal)
    subscriptions.push(
      ble.onDeviceDisconnected(id, () => onError(new Error('Bluetooth sensor disconnected.'))),
    )
    const device = await connected.discoverAllServicesAndCharacteristics()
    checkCancelled(signal)
    await setup(
      device,
      (sub) => {
        if (closing) sub.remove()
        else subscriptions.push(sub)
      },
      onError,
    )
    checkCancelled(signal)
    if (setupError) throw setupError
    if (closing) throw new Error('Bluetooth sensor setup timed out.')
    ready = true
    return { device, close }
  } catch (error) {
    await close()
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

export function createTrainerRadio(): TrainerRadio {
  return {
    async scan(kind, signal) {
      const ble = await poweredRadio()
      checkCancelled(signal)
      const found = new Map<string, TrainerDevice>()
      try {
        await new Promise<void>((resolve, reject) => {
          const finish = () => {
            clearTimeout(timer)
            signal?.removeEventListener('abort', finish)
            resolve()
          }
          const fail = (error: Error) => {
            clearTimeout(timer)
            signal?.removeEventListener('abort', finish)
            reject(error)
          }
          const timer = setTimeout(finish, 4500)
          signal?.addEventListener('abort', finish, { once: true })
          void ble
            .startDeviceScan(kind === 'heartRate' ? [heartRate] : null, null, (error, device) => {
              if (error) {
                fail(error)
                return
              }
              if (!device) return
              const name = device.localName || device.name
              if (name || kind === 'heartRate' || device.serviceUUIDs?.includes(ftms)) {
                found.set(device.id, { id: device.id, name: name || 'Unnamed sensor' })
              }
            })
            .catch(fail)
        })
        checkCancelled(signal)
        return [...found.values()]
      } finally {
        await ble.stopDeviceScan().catch(() => {})
      }
    },

    async openTrainer(id, signal, events) {
      const unsupported = () =>
        new UnsupportedTrainerError(
          'This device does not support the FTMS power and slope controls required for a Ride.',
        )
      const { device, close } = await openDevice(
        id,
        signal,
        events.lost,
        async (device, watch, onError) => {
          const services = await device.services()
          if (!services.some((service) => service.uuid === ftms)) throw unsupported()
          const characteristics = await device.characteristicsForService(ftms)
          const data = characteristics.find((c) => c.uuid === bikeData)
          const control = characteristics.find((c) => c.uuid === controlPoint)
          if (
            !data?.isNotifiable ||
            !control?.isIndicatable ||
            !control.isWritableWithResponse ||
            !characteristics.some((c) => c.uuid === feature && c.isReadable)
          )
            throw unsupported()
          checkCancelled(signal)
          watch(
            control.monitor(
              (error, value) => {
                if (error) onError(error)
                else if (value?.value) events.indication(toByteArray(value.value))
              },
              undefined,
              'indication',
            ),
          )
          watch(
            data.monitor((error, value) => {
              if (error) onError(error)
              else if (value?.value) events.data(toByteArray(value.value))
            }),
          )
          const capabilities = (await device.readCharacteristicForService(ftms, feature)).value
          const bytes = capabilities ? toByteArray(capabilities) : new Uint8Array()
          const required = (1 << 3) | (1 << 13)
          if (
            bytes.length < 8 ||
            (new DataView(bytes.buffer).getUint32(4, true) & required) !== required
          )
            throw unsupported()
        },
      )
      return {
        close,
        async write(bytes) {
          const payload = fromByteArray(bytes)
          await device.writeCharacteristicWithResponseForService(ftms, controlPoint, payload)
        },
      }
    },

    async openHeartRate(id, signal, events) {
      const { close } = await openDevice(
        id,
        signal,
        events.lost,
        async (device, watch, onError) => {
          const services = await device.services()
          if (!services.some((service) => service.uuid === heartRate)) {
            throw new Error('This device does not provide Bluetooth heart rate.')
          }
          checkCancelled(signal)
          watch(
            device.monitorCharacteristicForService(heartRate, measurement, (error, value) => {
              if (error) onError(error)
              else if (value?.value) {
                const bpm = parseHeartRateMeasurement(toByteArray(value.value))
                if (bpm !== null) events.data(bpm)
              }
            }),
          )
        },
      )
      return close
    },
  }
}
