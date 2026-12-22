// The rider's trainer and heart rate strap. They stay connected between rides and while screens change.
import type { TrainerConnectionState, TrainerDevice } from '../core/trainer-link'
import type { BluetoothIssue, BluetoothWatch } from './bluetooth-support'
import {
  BluetoothUnavailableError,
  createBluetoothTrainer,
  PickerClosedError,
  type BluetoothTrainer,
  type SensorKind,
  type TrainerRadio,
} from './trainer'

/** A connected trainer, lent to one ride. */
export type PairedTrainer = {
  link: BluetoothTrainer
  /** Ends the ride's hold: back to a flat road and real time, so the last target doesn't stay on the trainer. */
  release(): void
}

export type SensorsState = {
  connection: TrainerConnectionState
  trainer: TrainerDevice | null
  strap: TrainerDevice | null
  /** What the latest scan found, until one is chosen. */
  devices: readonly TrainerDevice[]
  kind: SensorKind
  busy: boolean
  error: string | null
  /** Web only: why Bluetooth cannot be used, until it can. */
  issue: BluetoothIssue | null
}

export type Sensors = ReturnType<typeof createSensors>

type Memory = {
  load(): Promise<TrainerDevice | undefined>
  save(device: TrainerDevice): Promise<void>
}

const text = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback

/** `radio` is null where the app has no Bluetooth, such as a browser without Web Bluetooth. */
export function createSensors(radio: TrainerRadio | null, memory: Memory, watch?: BluetoothWatch) {
  const link = radio && createBluetoothTrainer(radio)
  let state: SensorsState = {
    connection: 'disconnected',
    trainer: null,
    strap: null,
    devices: [],
    kind: 'trainer',
    busy: false,
    error: null,
    issue: null,
  }
  const listeners = new Set<() => void>()
  let started = false
  /** Counts the rider's changes of trainer, so a slower, older one gives way to the latest. */
  let swap = 0
  let strap: { abort: AbortController; close?: () => Promise<void> } | null = null

  function set(change: Partial<SensorsState>) {
    state = { ...state, ...change }
    listeners.forEach((listener) => listener())
  }

  // What the page can tell, and what a failed picker found out, which says more.
  let watched: BluetoothIssue | null = null
  let picked: 'off' | 'blocked' | null = null
  const report = () => set({ issue: picked ?? watched })
  watch?.((issue) => {
    watched = issue
    if (issue === null) picked = null
    report()
  })

  link?.subscribeConnectionState((connection) => set({ connection, error: link.getError() }))

  async function connect(device: TrainerDevice, remembered: boolean) {
    if (!link) return
    set({ trainer: device, devices: [], error: null })
    try {
      await link.connect(device.id, remembered)
      if (!remembered) await memory.save(device)
    } catch (reason) {
      // A scan or a disconnect cancels the attempt; that is no error.
      if (state.trainer === device) set({ error: text(reason, 'Trainer connection failed.') })
    }
  }

  async function letGoOfTrainer() {
    set({ trainer: null })
    await link?.disconnect()
  }

  function disconnectTrainer() {
    swap++
    return letGoOfTrainer()
  }

  async function disconnectStrap() {
    const session = strap
    strap = null
    session?.abort.abort()
    link?.setHeartRate()
    set({ strap: null })
    await session?.close?.()
  }

  async function connectStrap(device: TrainerDevice) {
    if (!radio || !link) return
    set({ busy: true, devices: [], error: null })
    const previous = disconnectStrap()
    const session: NonNullable<typeof strap> = { abort: new AbortController() }
    strap = session
    try {
      await previous
      session.close = await radio.openHeartRate(device.id, session.abort.signal, {
        data: (bpm) => {
          if (strap === session) link.setHeartRate(bpm)
        },
        lost: (reason) => {
          if (strap !== session) return
          void disconnectStrap()
          set({ error: reason.message })
        },
      })
      if (strap === session) set({ strap: device })
      else await session.close()
    } catch (reason) {
      if (strap === session) {
        await disconnectStrap()
        set({ error: text(reason, 'Heart rate strap connection failed.') })
      }
    } finally {
      set({ busy: false })
    }
  }

  /** The browser's own picker: one tap picks a device and connects it. */
  async function pick(kind: SensorKind, all: boolean) {
    let device: TrainerDevice | undefined
    try {
      // Straight from the tap: the picker only opens before anything has been awaited.
      device = (await radio!.scan(kind, undefined, { all }))[0]
      picked = null
      report()
    } catch (reason) {
      // A picker that could not open says why; one that opened shows Bluetooth works.
      picked = reason instanceof BluetoothUnavailableError ? reason.reason : null
      report()
      if (reason instanceof BluetoothUnavailableError) set({ error: null })
      else if (!(reason instanceof PickerClosedError))
        set({ error: text(reason, 'Bluetooth scan failed.') })
    } finally {
      set({ busy: false })
    }
    if (!device) return
    if (kind === 'heartRate') return connectStrap(device)
    // The old trainer is let go only now, so closing the picker costs nothing.
    if (state.trainer?.id === device.id && state.connection !== 'disconnected') return
    const mine = ++swap
    await letGoOfTrainer()
    if (swap === mine) await connect(device, false)
  }

  return {
    available: link !== null,
    /** Pairing happens in the browser's picker, so scanning has no list to show. */
    picker: radio?.picker === true,
    link,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Reconnects the last trainer used, and keeps trying until it wakes up. */
    start() {
      if (started || !link) return
      started = true
      const asked = swap
      void memory.load().then(async (device) => {
        const free = () => !state.trainer && !state.busy && swap === asked
        if (!device || !free()) return
        // A browser forgets paired devices on reload unless it can hand them back.
        if (radio?.reacquire && !(await radio.reacquire(device.id))) {
          if (free()) set({ error: `Pair ${device.name} again to reconnect.` })
          return
        }
        if (free()) void connect(device, true)
      })
    },
    /** Looking for a trainer lets go of the current one, since a connected trainer doesn't show up in a scan. */
    async scan(kind: SensorKind, options?: { all?: boolean }) {
      if (!radio || !link || state.busy) return
      // A picker the rider closes leaves the panel as it was, so its message stays until a device is chosen.
      if (radio.picker) {
        set({ kind, busy: true, devices: [] })
        return pick(kind, options?.all === true)
      }
      set({ kind, busy: true, devices: [], error: null })
      try {
        if (kind === 'trainer') await disconnectTrainer()
        const devices = await radio.scan(kind)
        set({
          devices,
          error:
            devices.length > 0
              ? null
              : kind === 'trainer'
                ? 'No devices found. Wake your trainer and scan again.'
                : 'No heart rate straps found. Put on your strap and scan again.',
        })
      } catch (reason) {
        set({ error: text(reason, 'Bluetooth scan failed.') })
      } finally {
        set({ busy: false })
      }
    },
    /** Connects a device from the latest scan. */
    choose: (device: TrainerDevice) =>
      state.kind === 'trainer' ? connect(device, false) : connectStrap(device),
    disconnectTrainer,
    disconnectStrap,
    /** The trainer for a ride, or null if none is connected right now. */
    trainer(): PairedTrainer | null {
      if (!link || state.connection !== 'connected') return null
      return {
        link,
        release() {
          link.useClock(Date.now)
          link.setControl({ kind: 'slope', slope: 0 })
        },
      }
    },
  }
}
