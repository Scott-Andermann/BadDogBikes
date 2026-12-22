// The TrainerRadio for browsers with Web Bluetooth. Chrome's own picker does the scanning.
import { parseHeartRateMeasurement } from '../core/ftms'
import type { TrainerDevice } from '../core/trainer-link'
import {
  bikeData,
  controlPoint,
  feature,
  ftms,
  heartRate,
  measurement,
  supportsPowerAndSlope,
} from './gatt'
import {
  BluetoothUnavailableError,
  PickerClosedError,
  UnsupportedTrainerError,
  type SensorKind,
  type TrainerRadio,
} from './trainer'

// Only the parts of Web Bluetooth used here.
type Listener = (event: { target: unknown }) => void
type Characteristic = {
  properties: { notify: boolean; indicate: boolean; write: boolean; read: boolean }
  value?: DataView
  addEventListener(type: 'characteristicvaluechanged', listener: Listener): void
  removeEventListener(type: 'characteristicvaluechanged', listener: Listener): void
  startNotifications(): Promise<unknown>
  stopNotifications(): Promise<unknown>
  readValue(): Promise<DataView>
  writeValueWithResponse(bytes: Uint8Array): Promise<void>
  uuid: string
}
type Server = {
  connected: boolean
  connect(): Promise<Server>
  disconnect(): void
  getPrimaryService(uuid: string): Promise<{ getCharacteristics(): Promise<Characteristic[]> }>
}
type WebDevice = {
  id: string
  name?: string
  gatt?: Server
  addEventListener(type: 'gattserverdisconnected', listener: Listener): void
  removeEventListener(type: 'gattserverdisconnected', listener: Listener): void
}
type WebBluetooth = {
  requestDevice(options: object): Promise<WebDevice>
  getDevices?(): Promise<WebDevice[]>
}

const setupTimeout = 12000
const maxNameLength = 64

/** Names come from the device. Drop control and direction characters, and cap the length. */
function cleanName(name: string | undefined): string {
  const clean = Array.from((name ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim())
    .slice(0, maxNameLength)
    .join('')
  return clean || 'Unnamed sensor'
}

const bytesOf = (view: DataView) =>
  new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength))

const bluetooth = () =>
  (globalThis.navigator as { bluetooth?: WebBluetooth } | undefined)?.bluetooth

const errorName = (reason: unknown) => (reason as { name?: string } | null)?.name

function pickerError(reason: unknown): Error {
  const { name, message } = (reason ?? {}) as { name?: string; message?: string }
  const blocked = () =>
    new BluetoothUnavailableError(
      'blocked',
      'Chrome blocked Bluetooth here. Allow Bluetooth for this site and try again.',
    )
  // Chrome uses NotFoundError for all of these and only its wording tells them apart.
  if (name === 'NotFoundError') {
    if (/cancel/i.test(message ?? '')) return new PickerClosedError('The device picker was closed.')
    if (/disabled|denied|permission/i.test(message ?? '')) return blocked()
    return new BluetoothUnavailableError(
      'off',
      'No Bluetooth adapter found. Turn Bluetooth on and try again.',
    )
  }
  if (name === 'SecurityError' || name === 'NotAllowedError') return blocked()
  return reason instanceof Error ? reason : new Error('Bluetooth scan failed.')
}

export function createWebTrainerRadio(): TrainerRadio {
  const devices = new Map<string, WebDevice>()
  /** Live attempts on each device, trainer and strap alike: they share one GATT link. */
  const users = new Map<string, Set<symbol>>()

  type Setup = {
    server: Server
    step<T>(work: Promise<T>): Promise<T>
    watch(c: Characteristic, h: Listener): void
  }

  /** Connects and runs `setup` one step at a time, all under one timeout. Nothing lingers after close. */
  async function openDevice<T>(
    id: string,
    signal: AbortSignal,
    lost: (error: Error) => void,
    setup: (context: Setup) => Promise<T>,
  ) {
    const device = devices.get(id)
    const gatt = device?.gatt
    if (!device || !gatt) throw new Error('Pair this device again to connect it.')
    if (signal.aborted) throw new Error('Bluetooth operation cancelled.')

    const attempt = Symbol(id)
    if (!users.has(id)) users.set(id, new Set())
    users.get(id)!.add(attempt)
    const watched: Characteristic[] = []
    let closed = false
    let ready = false
    let reported = false
    let stop!: (error: Error) => void
    const stopped = new Promise<never>((_, reject) => {
      stop = reject
    })
    stopped.catch(() => {})
    const step = <U>(work: Promise<U>) => Promise.race([work, stopped])
    const removers: (() => void)[] = []

    function close() {
      if (!closed) {
        closed = true
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        removers.splice(0).forEach((remove) => remove())
        users.get(id)!.delete(attempt)
        if (users.get(id)!.size === 0) gatt!.disconnect()
        // The link stays up for the others, so stop what this attempt started.
        else
          watched.forEach((characteristic) => {
            characteristic.stopNotifications().catch(() => {})
          })
      }
      return Promise.resolve()
    }
    function cancel() {
      stop(new Error('Bluetooth operation cancelled.'))
      void close()
    }
    const onDisconnect: Listener = () => {
      if (closed) return
      const error = new Error('Bluetooth sensor disconnected.')
      if (!ready) stop(error)
      else if (!reported) {
        reported = true
        lost(error)
      }
    }
    function watch(characteristic: Characteristic, handler: Listener) {
      if (closed) return
      const listener: Listener = (event) => {
        if (!closed) handler(event)
      }
      characteristic.addEventListener('characteristicvaluechanged', listener)
      watched.push(characteristic)
      removers.push(() =>
        characteristic.removeEventListener('characteristicvaluechanged', listener),
      )
    }

    signal.addEventListener('abort', cancel, { once: true })
    device.addEventListener('gattserverdisconnected', onDisconnect)
    removers.push(() => device.removeEventListener('gattserverdisconnected', onDisconnect))
    const timer = setTimeout(() => {
      stop(new Error('Bluetooth sensor setup timed out.'))
      void close()
    }, setupTimeout)
    try {
      const connecting = gatt.connect()
      // Chrome has no timeout of its own. A connect that lands after we gave up must not stay open.
      connecting.then(
        () => {
          if (closed && users.get(id)!.size === 0) gatt.disconnect()
        },
        () => {},
      )
      const server = await step(connecting)
      const result = await setup({ server, step, watch })
      ready = true
      return { result, close, isClosed: () => closed }
    } catch (error) {
      await close()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    picker: true,

    async scan(kind: SensorKind, signal, options) {
      if (signal?.aborted) throw new Error('Bluetooth operation cancelled.')
      const web = bluetooth()
      if (!web) throw new Error('This browser does not support Bluetooth.')
      // Requested straight away: Chrome only opens the picker from the tap that started this.
      const optionalServices = [ftms, heartRate]
      const request =
        kind === 'trainer' && options?.all
          ? { acceptAllDevices: true, optionalServices }
          : { filters: [{ services: [kind === 'heartRate' ? heartRate : ftms] }], optionalServices }
      let device: WebDevice
      try {
        device = await web.requestDevice(request)
      } catch (reason) {
        throw pickerError(reason)
      }
      devices.set(device.id, device)
      return [{ id: device.id, name: cleanName(device.name) } satisfies TrainerDevice]
    },

    async reacquire(id) {
      try {
        const known = await bluetooth()?.getDevices?.()
        const device = known?.find((candidate) => candidate.id === id)
        if (!device) return false
        devices.set(device.id, device)
        return true
      } catch {
        return false
      }
    },

    async openTrainer(id, signal, events) {
      const unsupported = () =>
        new UnsupportedTrainerError(
          'This device does not support the FTMS power and slope controls required for a Ride.',
        )
      const {
        result: control,
        close,
        isClosed,
      } = await openDevice(id, signal, events.lost, async ({ server, step, watch }) => {
        let characteristics: Characteristic[]
        try {
          const service = await step(server.getPrimaryService(ftms))
          characteristics = await step(service.getCharacteristics())
        } catch (reason) {
          throw errorName(reason) === 'NotFoundError' ? unsupported() : reason
        }
        const data = characteristics.find((c) => c.uuid === bikeData)
        const control = characteristics.find((c) => c.uuid === controlPoint)
        const features = characteristics.find((c) => c.uuid === feature)
        if (
          !data?.properties.notify ||
          !control?.properties.indicate ||
          !control.properties.write ||
          !features?.properties.read
        )
          throw unsupported()
        watch(control, ({ target }) => {
          const value = (target as Characteristic).value
          if (value) events.indication(bytesOf(value))
        })
        await step(control.startNotifications())
        watch(data, ({ target }) => {
          const value = (target as Characteristic).value
          if (value) events.data(bytesOf(value))
        })
        await step(data.startNotifications())
        if (!supportsPowerAndSlope(bytesOf(await step(features.readValue())))) throw unsupported()
        return control
      })
      return {
        close,
        async write(bytes) {
          if (isClosed()) throw new Error('Trainer disconnected.')
          await control.writeValueWithResponse(bytes)
        },
      }
    },

    async openHeartRate(id, signal, events) {
      const { close } = await openDevice(
        id,
        signal,
        events.lost,
        async ({ server, step, watch }) => {
          let characteristics: Characteristic[]
          try {
            const service = await step(server.getPrimaryService(heartRate))
            characteristics = await step(service.getCharacteristics())
          } catch (reason) {
            if (errorName(reason) !== 'NotFoundError') throw reason
            throw new Error('This device does not provide Bluetooth heart rate.')
          }
          const reading = characteristics.find((c) => c.uuid === measurement)
          if (!reading) throw new Error('This device does not provide Bluetooth heart rate.')
          watch(reading, ({ target }) => {
            const value = (target as Characteristic).value
            const bpm = value ? parseHeartRateMeasurement(bytesOf(value)) : null
            if (bpm !== null) events.data(bpm)
          })
          await step(reading.startNotifications())
        },
      )
      return close
    },
  }
}
