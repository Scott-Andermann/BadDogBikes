import { createWebTrainerRadio } from './bluetooth-radio'
import { bikeData, controlPoint, feature, ftms, heartRate, measurement } from './gatt'
import { PickerClosedError, UnsupportedTrainerError } from './trainer'

type Listener = (event: { target: unknown }) => void
const emitter = () => {
  const listeners = new Map<string, Set<Listener>>()
  return {
    add: (type: string, listener: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(listener)
    },
    remove: (type: string, listener: Listener) => void listeners.get(type)?.delete(listener),
    emit: (type: string, target?: unknown) =>
      listeners.get(type)?.forEach((listener) => listener({ target })),
    count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  }
}

const view = (bytes: number[], pad = 0) => {
  const buffer = new Uint8Array([...Array(pad).fill(0xee), ...bytes, 0xee, 0xee]).buffer
  return new DataView(buffer, pad, bytes.length)
}

function fakeCharacteristic(uuid: string, properties: Record<string, boolean>, value?: DataView) {
  const events = emitter()
  const steps: string[] = []
  const characteristic = {
    uuid,
    properties,
    value,
    events,
    addEventListener: events.add,
    removeEventListener: events.remove,
    stopNotifications: jest.fn(async () => {}),
    startNotifications: jest.fn(async () => {
      steps.push(`notify ${uuid}`)
    }),
    readValue: jest.fn(async (): Promise<DataView> => {
      steps.push(`read ${uuid}`)
      return characteristic.value!
    }),
    writeValueWithResponse: jest.fn(async (bytes: Uint8Array) => {
      steps.push(`write ${[...bytes]}`)
    }),
    push(bytes: number[], pad = 0) {
      characteristic.value = view(bytes, pad)
      events.emit('characteristicvaluechanged', characteristic)
    },
  }
  return { characteristic, steps }
}

const goodFeature = [0, 0, 0, 0, 0x08, 0x20, 0, 0]

function fakeDevice(
  id: string,
  name: string | undefined,
  services: Record<string, ReturnType<typeof fakeCharacteristic>['characteristic'][]> = {},
) {
  const events = emitter()
  const connects: { resolve(): void; reject(error: Error): void }[] = []
  const device = {
    id,
    name,
    events,
    addEventListener: events.add,
    removeEventListener: events.remove,
    gatt: {
      connected: false,
      connect: jest.fn(
        () =>
          new Promise((resolve, reject) => {
            connects.push({
              resolve: () => {
                device.gatt.connected = true
                resolve(device.gatt)
              },
              reject,
            })
          }),
      ),
      disconnect: jest.fn(() => {
        device.gatt.connected = false
        events.emit('gattserverdisconnected', device)
      }),
      getPrimaryService: jest.fn(async (uuid: string) => {
        const list = services[uuid]
        if (!list)
          throw Object.assign(new Error('No Services matching UUID'), { name: 'NotFoundError' })
        return { getCharacteristics: async () => list }
      }),
    },
    finishConnect: (index = connects.length - 1) => connects[index]!.resolve(),
    dropLink: () => {
      device.gatt.connected = false
      events.emit('gattserverdisconnected', device)
    },
  }
  return device
}

function trainerDevice(id = 'trainer-1', feat = goodFeature) {
  const data = fakeCharacteristic(bikeData, { notify: true })
  const control = fakeCharacteristic(controlPoint, { indicate: true, write: true })
  const features = fakeCharacteristic(feature, { read: true }, view(feat, 3))
  const device = fakeDevice(id, 'Tacx', {
    [ftms]: [data.characteristic, control.characteristic, features.characteristic],
  })
  return {
    device,
    data: data.characteristic,
    control: control.characteristic,
    features: features.characteristic,
  }
}

function install(bluetooth: Record<string, unknown>) {
  Object.defineProperty(globalThis, 'navigator', { value: { bluetooth }, configurable: true })
}
afterEach(() => {
  jest.useRealTimers()
  Reflect.deleteProperty(globalThis, 'navigator')
})

const rejection = (name: string, message: string) => Object.assign(new Error(message), { name })

describe('the picker', () => {
  test('opens synchronously with FTMS devices first, and only FTMS and heart rate readable', async () => {
    const requestDevice = jest.fn<Promise<unknown>, [object]>(async () => fakeDevice('t1', 'Tacx'))
    install({ requestDevice })
    const radio = createWebTrainerRadio()

    const scan = radio.scan('trainer')
    expect(requestDevice).toHaveBeenCalledTimes(1)
    expect(requestDevice.mock.calls[0]![0]).toEqual({
      filters: [{ services: [ftms] }],
      optionalServices: [ftms, heartRate],
    })
    expect(await scan).toEqual([{ id: 't1', name: 'Tacx' }])
  })

  test('"all devices" is only asked for when requested, and still requests FTMS', async () => {
    const requestDevice = jest.fn<Promise<unknown>, [object]>(async () => fakeDevice('t1', 'Odd'))
    install({ requestDevice })
    const radio = createWebTrainerRadio()

    await radio.scan('trainer', undefined, { all: true })
    expect(requestDevice.mock.calls[0]![0]).toEqual({
      acceptAllDevices: true,
      optionalServices: [ftms, heartRate],
    })
    await radio.scan('heartRate', undefined, { all: true })
    expect(requestDevice.mock.calls[1]![0]).toEqual({
      filters: [{ services: [heartRate] }],
      optionalServices: [ftms, heartRate],
    })
  })

  test('names are capped and stripped of control and direction characters before they are shown', async () => {
    const hostile = `\u202eevil\u0007${'x'.repeat(100)}`
    install({ requestDevice: async () => fakeDevice('t1', hostile) })
    const [device] = await createWebTrainerRadio().scan('trainer')
    expect(device!.name).toBe(`evil${'x'.repeat(60)}`)
    install({ requestDevice: async () => fakeDevice('t2', '\u2066\u0000') })
    expect((await createWebTrainerRadio().scan('trainer'))[0]!.name).toBe('Unnamed sensor')
  })

  test('closing the picker is told apart from a missing adapter', async () => {
    install({
      requestDevice: async () => {
        throw rejection('NotFoundError', 'User cancelled the requestDevice() chooser.')
      },
    })
    await expect(createWebTrainerRadio().scan('trainer')).rejects.toBeInstanceOf(PickerClosedError)

    install({
      requestDevice: async () => {
        throw rejection('NotFoundError', 'Bluetooth adapter not available.')
      },
    })
    const error = await createWebTrainerRadio()
      .scan('trainer')
      .catch((reason: Error) => reason)
    expect(error).not.toBeInstanceOf(PickerClosedError)
    expect((error as Error).message).toMatch(/Bluetooth/)
  })
})

describe('after a reload', () => {
  test('reconnects only a device getDevices returns with exactly the saved id', async () => {
    const getDevices = jest.fn(async () => [fakeDevice('other', 'A'), fakeDevice('saved', 'B')])
    install({ requestDevice: jest.fn(), getDevices })
    const radio = createWebTrainerRadio()
    expect(await radio.reacquire!('save')).toBe(false)
    expect(await radio.reacquire!('saved')).toBe(true)
  })

  test('is false where getDevices is missing or fails', async () => {
    install({ requestDevice: jest.fn() })
    expect(await createWebTrainerRadio().reacquire!('saved')).toBe(false)
    install({
      requestDevice: jest.fn(),
      getDevices: async () => {
        throw rejection('SecurityError', 'blocked')
      },
    })
    expect(await createWebTrainerRadio().reacquire!('saved')).toBe(false)
  })
})

async function pairedTrainer(parts = trainerDevice()) {
  install({ requestDevice: async () => parts.device })
  const radio = createWebTrainerRadio()
  const [picked] = await radio.scan('trainer')
  return { radio, id: picked!.id, ...parts }
}

const handlers = () => ({
  data: jest.fn<void, [Uint8Array]>(),
  indication: jest.fn<void, [Uint8Array]>(),
  lost: jest.fn<void, [Error]>(),
})

describe('a trainer', () => {
  test('connects one step after another and passes values on from the view window', async () => {
    const { radio, id, device, data, control } = await pairedTrainer()
    const events = handlers()
    const opening = radio.openTrainer(id, new AbortController().signal, events)
    await Promise.resolve()
    device.finishConnect()
    const trainer = await opening

    expect(control.startNotifications).toHaveBeenCalled()
    expect(data.startNotifications).toHaveBeenCalled()
    control.push([0x80, 0x00, 0x01], 5)
    data.push([0x44, 0x00, 0x10, 0x20, 0x00, 0xfa, 0x00], 3)
    expect(events.indication).toHaveBeenCalledWith(Uint8Array.of(0x80, 0, 1))
    expect(events.data).toHaveBeenCalledWith(Uint8Array.of(0x44, 0, 0x10, 0x20, 0, 0xfa, 0))

    await trainer.write(Uint8Array.of(0x00))
    expect(control.writeValueWithResponse).toHaveBeenCalledWith(Uint8Array.of(0x00))
  })

  const withoutFtms = () => {
    const parts = trainerDevice('a')
    parts.device.gatt.getPrimaryService = jest.fn<Promise<never>, [string]>(async () => {
      throw rejection('NotFoundError', 'No Services matching UUID')
    })
    return parts
  }
  test.each([
    ['no FTMS service', withoutFtms],
    ['a short feature value', () => trainerDevice('b', [0, 0, 0, 0])],
    ['no power target bit', () => trainerDevice('c', [0, 0, 0, 0, 0x00, 0x20, 0, 0])],
    ['no slope bit', () => trainerDevice('d', [0, 0, 0, 0, 0x08, 0x00, 0, 0])],
  ])('%s is an unsupported trainer', async (_name, build) => {
    const parts = build()
    const { radio, id, device } = await pairedTrainer(parts)
    const opening = radio.openTrainer(id, new AbortController().signal, handlers())
    await Promise.resolve()
    device.finishConnect()
    await expect(opening).rejects.toBeInstanceOf(UnsupportedTrainerError)
    expect(device.gatt.disconnect).toHaveBeenCalled()
    expect(device.events.count()).toBe(0)
  })

  test('a dropout is reported once while connected, and our own close is not a dropout', async () => {
    const { radio, id, device, data } = await pairedTrainer()
    const events = handlers()
    const opening = radio.openTrainer(id, new AbortController().signal, events)
    await Promise.resolve()
    device.finishConnect()
    const trainer = await opening
    device.dropLink()
    expect(events.lost).toHaveBeenCalledTimes(1)

    await trainer.close()
    expect(device.events.count()).toBe(0)
    expect(data.events.count()).toBe(0)

    const again = await pairedTrainer()
    const second = handlers()
    const reopening = again.radio.openTrainer(again.id, new AbortController().signal, second)
    await Promise.resolve()
    again.device.finishConnect()
    const secondTrainer = await reopening
    await secondTrainer.close()
    expect(second.lost).not.toHaveBeenCalled()
    again.data.push([0, 0, 0, 0])
    expect(second.data).not.toHaveBeenCalled()
  })

  test('cancelling while the connect is pending stops at once and lets go if it connects later', async () => {
    const { radio, id, device } = await pairedTrainer()
    const abort = new AbortController()
    const opening = radio.openTrainer(id, abort.signal, handlers())
    await Promise.resolve()
    abort.abort()
    await expect(opening).rejects.toThrow(/cancel/i)
    device.gatt.disconnect.mockClear()
    device.finishConnect()
    await Promise.resolve()
    await Promise.resolve()
    expect(device.gatt.disconnect).toHaveBeenCalled()
  })

  test('a late connect from a cancelled attempt does not cut a newer live link', async () => {
    const { radio, id, device } = await pairedTrainer()
    const abort = new AbortController()
    const first = radio.openTrainer(id, abort.signal, handlers())
    await Promise.resolve()
    abort.abort()
    await expect(first).rejects.toThrow(/cancel/i)

    const second = radio.openTrainer(id, new AbortController().signal, handlers())
    await Promise.resolve()
    device.finishConnect(1)
    await second
    device.gatt.disconnect.mockClear()

    device.finishConnect(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
    expect(device.gatt.connected).toBe(true)
  })

  test('a connect that never answers times out, and so does any later step', async () => {
    jest.useFakeTimers()
    const { radio, id, device, features } = await pairedTrainer()
    const stuck = radio.openTrainer(id, new AbortController().signal, handlers())
    const failed = expect(stuck).rejects.toThrow(/timed out/i)
    await jest.advanceTimersByTimeAsync(12_000)
    await failed
    expect(device.gatt.disconnect).toHaveBeenCalled()

    const second = trainerDevice('slow')
    second.features.readValue.mockImplementation(() => new Promise(() => {}))
    const again = await pairedTrainer(second)
    const opening = again.radio.openTrainer(again.id, new AbortController().signal, handlers())
    const failedRead = expect(opening).rejects.toThrow(/timed out/i)
    await jest.advanceTimersByTimeAsync(0)
    again.device.finishConnect()
    await jest.advanceTimersByTimeAsync(12_000)
    await failedRead
    expect(again.device.gatt.disconnect).toHaveBeenCalled()
    expect(features).toBeDefined()
  })

  test('an unknown device asks for pairing again instead of waiting', async () => {
    install({ requestDevice: jest.fn() })
    const radio = createWebTrainerRadio()
    await expect(
      radio.openTrainer('ghost', new AbortController().signal, handlers()),
    ).rejects.toThrow(/pair/i)
  })
})

describe('a heart rate strap', () => {
  test('streams readings from the view window and stops after close', async () => {
    const reading = fakeCharacteristic(measurement, { notify: true })
    const device = fakeDevice('h1', 'Strap', { [heartRate]: [reading.characteristic] })
    install({ requestDevice: async () => device })
    const radio = createWebTrainerRadio()
    const [picked] = await radio.scan('heartRate')
    const events = { data: jest.fn(), lost: jest.fn() }
    const opening = radio.openHeartRate(picked!.id, new AbortController().signal, events)
    await Promise.resolve()
    device.finishConnect()
    const close = await opening
    reading.characteristic.push([0x00, 72], 4)
    expect(events.data).toHaveBeenCalledWith(72)
    await close()
    reading.characteristic.push([0x00, 99])
    expect(events.data).toHaveBeenCalledTimes(1)
    expect(events.lost).not.toHaveBeenCalled()
  })

  test('a device without the heart rate service is refused', async () => {
    const device = fakeDevice('h2', 'Watch', {})
    install({ requestDevice: async () => device })
    const radio = createWebTrainerRadio()
    const [picked] = await radio.scan('heartRate')
    const opening = radio.openHeartRate(picked!.id, new AbortController().signal, {
      data: jest.fn(),
      lost: jest.fn(),
    })
    await Promise.resolve()
    device.finishConnect()
    await expect(opening).rejects.toThrow(/heart rate/i)
  })
})

describe('a trainer that is also the heart rate strap', () => {
  async function dual(hrService = true) {
    const data = fakeCharacteristic(bikeData, { notify: true })
    const control = fakeCharacteristic(controlPoint, { indicate: true, write: true })
    const features = fakeCharacteristic(feature, { read: true }, view(goodFeature, 3))
    const reading = fakeCharacteristic(measurement, { notify: true })
    const device = fakeDevice('dual', 'Kickr', {
      [ftms]: [data.characteristic, control.characteristic, features.characteristic],
      ...(hrService ? { [heartRate]: [reading.characteristic] } : {}),
    })
    install({ requestDevice: async () => device })
    const radio = createWebTrainerRadio()
    const [picked] = await radio.scan('trainer')
    const id = picked!.id
    const tick = async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve()
    }
    const openTrainer = async () => {
      const events = handlers()
      const opening = radio.openTrainer(id, new AbortController().signal, events)
      await tick()
      device.finishConnect()
      return { events, trainer: await opening }
    }
    const openStrap = async (signal = new AbortController().signal) => {
      const events = { data: jest.fn(), lost: jest.fn() }
      const opening = radio.openHeartRate(id, signal, events)
      await tick()
      device.finishConnect()
      return { events, close: await opening }
    }
    return {
      radio,
      id,
      device,
      data: data.characteristic,
      reading: reading.characteristic,
      openTrainer,
      openStrap,
      tick,
    }
  }

  test('letting go of the strap leaves the trainer connected and receiving', async () => {
    const { device, data, reading, openTrainer, openStrap } = await dual()
    const { events } = await openTrainer()
    const strap = await openStrap()
    device.gatt.disconnect.mockClear()

    await strap.close()
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
    expect(device.gatt.connected).toBe(true)
    expect(reading.stopNotifications).toHaveBeenCalled()
    expect(reading.events.count()).toBe(0)
    data.push([0x44, 0x00, 0x10, 0x20])
    expect(events.data).toHaveBeenCalledTimes(1)
  })

  test('a strap setup that fails leaves the trainer connected', async () => {
    const { device, openTrainer, openStrap } = await dual(false)
    await openTrainer()
    device.gatt.disconnect.mockClear()
    await expect(openStrap()).rejects.toThrow(/heart rate/i)
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
    expect(device.gatt.connected).toBe(true)
  })

  test('a strap that is cancelled, then connects late, leaves the trainer connected', async () => {
    const { radio, id, device, openTrainer, tick } = await dual()
    await openTrainer()
    const abort = new AbortController()
    const opening = radio.openHeartRate(id, abort.signal, { data: jest.fn(), lost: jest.fn() })
    await tick()
    abort.abort()
    await expect(opening).rejects.toThrow(/cancel/i)
    device.gatt.disconnect.mockClear()
    device.finishConnect(1)
    await tick()
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
  })

  test('closing the trainer leaves the strap connected, and the last one out lets go', async () => {
    const { device, data, reading, openTrainer, openStrap } = await dual()
    const { events, trainer } = await openTrainer()
    const strap = await openStrap()
    device.gatt.disconnect.mockClear()

    await trainer.close()
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
    expect(data.stopNotifications).toHaveBeenCalled()
    expect(data.events.count()).toBe(0)
    reading.push([0x00, 80])
    expect(strap.events.data).toHaveBeenCalledWith(80)
    expect(events.lost).not.toHaveBeenCalled()

    await strap.close()
    expect(device.gatt.disconnect).toHaveBeenCalledTimes(1)
  })

  test('after a dropout both are told, and the strap letting go cannot cut the trainer that reconnected', async () => {
    const { radio, id, device, openTrainer, openStrap, tick } = await dual()
    const first = await openTrainer()
    const strap = await openStrap()
    device.dropLink()
    expect(first.events.lost).toHaveBeenCalledTimes(1)
    expect(strap.events.lost).toHaveBeenCalledTimes(1)

    await first.trainer.close()
    const events = handlers()
    const reopening = radio.openTrainer(id, new AbortController().signal, events)
    await tick()
    device.finishConnect()
    await reopening
    device.gatt.disconnect.mockClear()

    await strap.close()
    expect(device.gatt.disconnect).not.toHaveBeenCalled()
    expect(device.gatt.connected).toBe(true)
  })
})
