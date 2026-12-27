import { parseIndoorBikeData } from '../core/ftms'
import type { ControlPointCommand } from '../core/ftms'
import { createControlPointProcedure } from '../core/ftms-procedure'
import { sensorLimits, validControl } from '../core/trainer-link'
import type {
  TrainerConnectionState,
  TrainerControl,
  TrainerDevice,
  TrainerLink,
  TrainerTelemetry,
} from '../core/trainer-link'

export type SensorKind = 'trainer' | 'heartRate'

export interface TrainerRadio {
  /**
   * Radios with a `picker` list nothing themselves: scan opens the system's own device picker and
   * returns the one device the rider chose. It must be called straight from a tap, with nothing
   * awaited before it. Closing the picker rejects with PickerClosedError.
   */
  readonly picker?: boolean
  /** In a picker, `all` also offers devices that don't advertise the trainer service. */
  scan(
    kind: SensorKind,
    signal?: AbortSignal,
    options?: { all?: boolean },
  ): Promise<readonly TrainerDevice[]>
  /** Whether a device paired earlier can connect again without a picker, such as after a reload. */
  reacquire?(id: string): Promise<boolean>
  openTrainer(
    id: string,
    signal: AbortSignal,
    events: {
      data(bytes: Uint8Array): void
      indication(bytes: Uint8Array): void
      lost(error: Error): void
    },
  ): Promise<{
    write(bytes: Uint8Array): Promise<void>
    close(): Promise<void>
  }>
  openHeartRate(
    id: string,
    signal: AbortSignal,
    events: {
      data(bpm: number): void
      lost(error: Error): void
    },
  ): Promise<() => Promise<void>>
}

export class UnsupportedTrainerError extends Error {}

/** The rider closed the system's device picker without choosing. */
export class PickerClosedError extends Error {}

/** The picker could not open: Bluetooth is off or missing, or the rider's browser or computer blocks it. */
export class BluetoothUnavailableError extends Error {
  constructor(
    readonly reason: 'off' | 'blocked',
    message: string,
  ) {
    super(message)
  }
}

type HeartRate = { bpm: number; at: number }

const usableHeartRate = (bpm: number) =>
  bpm >= sensorLimits.heartRate.min && bpm <= sensorLimits.heartRate.max

type Attempt = {
  abort: AbortController
  close?: () => Promise<void>
  procedure?: ReturnType<typeof createControlPointProcedure>
  pump?: Promise<void>
  applied?: TrainerControl
  heartRate?: HeartRate
  closing?: Promise<void>
}

const controlKey = (control: TrainerControl) =>
  control.kind === 'erg' ? Math.round(control.watts) : Math.round(control.slope * 10000)

export function createBluetoothTrainer(radio: TrainerRadio, wallTime = Date.now) {
  let state: TrainerConnectionState = 'disconnected'
  let selected: string | undefined
  let current: Attempt | undefined
  let desired: TrainerControl | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let stopping: Promise<void> | undefined
  let timestamp = wallTime
  let strap: HeartRate | undefined
  let error: string | null = null
  const states = new Set<(value: TrainerConnectionState) => void>()
  const distance = new Set<(totalMeters: number) => void>()
  const samples = new Set<(sample: TrainerTelemetry) => void>()

  function heartRate() {
    const now = wallTime()
    if (strap && now - strap.at <= 5000) return strap.bpm
    const hr = state === 'connected' ? current?.heartRate : undefined
    return hr && now - hr.at <= 5000 ? hr.bpm : undefined
  }

  function publish(value: TrainerConnectionState, message: string | null = null) {
    state = value
    error = message
    states.forEach((listener) => listener(value))
  }

  function close(attempt: Attempt) {
    if (!attempt.closing) {
      attempt.procedure?.disconnect()
      attempt.abort.abort()
      attempt.closing = attempt.close?.() ?? Promise.resolve()
    }
    return attempt.closing
  }

  function scheduleReconnect(id: string) {
    clearTimeout(retry)
    retry = setTimeout(() => {
      if (selected === id && !current && !stopping) void open(id, true).catch(() => {})
    }, 2000)
  }

  async function lost(attempt: Attempt, id: string, reason: unknown, reconnect: boolean) {
    if (current !== attempt) return
    const cleanup = close(attempt)
    publish('disconnected', reason instanceof Error ? reason.message : 'Trainer disconnected')
    await cleanup
    if (current !== attempt) return
    current = undefined
    if (reconnect && selected === id && !(reason instanceof UnsupportedTrainerError))
      scheduleReconnect(id)
  }

  async function open(id: string, retryIfFailed: boolean) {
    const attempt: Attempt = { abort: new AbortController() }
    current = attempt
    let receiveIndication: ((bytes: Uint8Array) => void) | undefined
    let cadence: { rpm: number; at: number } | undefined
    let ready = false
    publish('connecting')
    try {
      const connection = await radio.openTrainer(id, attempt.abort.signal, {
        indication: (bytes) => receiveIndication?.(bytes),
        lost: (reason) => {
          void lost(attempt, id, reason, ready || retryIfFailed)
        },
        data: (bytes) => {
          if (current !== attempt || state !== 'connected') return
          const data = parseIndoorBikeData(bytes)
          if (!data) return
          const now = wallTime()
          if (data.cadenceRpm !== undefined && data.cadenceRpm <= sensorLimits.cadence.max)
            cadence = { rpm: data.cadenceRpm, at: now }
          if (data.heartRateBpm !== undefined && usableHeartRate(data.heartRateBpm))
            attempt.heartRate = { bpm: data.heartRateBpm, at: now }
          const totalMeters = data.totalDistanceMeters
          if (totalMeters !== undefined) distance.forEach((listener) => listener(totalMeters))
          if (data.watts === undefined) return
          const bpm = heartRate()
          const sample = {
            timestampMs: timestamp(),
            powerWatts: Math.max(0, data.watts),
            cadenceRpm: cadence && now - cadence.at <= 3000 ? cadence.rpm : 0,
            ...(bpm !== undefined && { heartRateBpm: bpm }),
          }
          samples.forEach((listener) => listener(sample))
        },
      })
      if (attempt.abort.signal.aborted) {
        await connection.close()
        throw new Error('Trainer connection cancelled')
      }
      attempt.close = connection.close
      const procedure = createControlPointProcedure({
        subscribe(listener) {
          receiveIndication = listener
          return () => {
            receiveIndication = undefined
          }
        },
        write: connection.write,
        armTimeout(callback, delay) {
          const timer = setTimeout(callback, delay)
          return () => clearTimeout(timer)
        },
      })
      attempt.procedure = procedure
      if (!(await procedure.run({ type: 'requestControl' })).success) {
        throw new Error(
          'Trainer refused FTMS control. Disconnect it from other training apps and try again.',
        )
      }
      if (!(await procedure.run({ type: 'startOrResume' })).success) {
        throw new Error('Trainer refused to start. Wake it up and try again.')
      }
      if (attempt.abort.signal.aborted || stopping) throw new Error('Trainer connection cancelled')
      ready = true
      publish('connected')
      reconcile(attempt, id)
    } catch (reason) {
      if (!attempt.abort.signal.aborted) await lost(attempt, id, reason, retryIfFailed)
      throw reason
    }
  }

  function reconcile(attempt: Attempt, id: string) {
    if (attempt.pump || !desired || stopping || state !== 'connected' || current !== attempt) return
    if (
      attempt.applied?.kind === desired.kind &&
      controlKey(attempt.applied) === controlKey(desired)
    )
      return
    attempt.pump = pump(attempt, id).finally(() => {
      attempt.pump = undefined
      reconcile(attempt, id)
    })
  }

  async function pump(attempt: Attempt, id: string) {
    const procedure = attempt.procedure!
    while (current === attempt && state === 'connected' && !stopping && desired) {
      const next = desired
      if (attempt.applied?.kind === next.kind && controlKey(attempt.applied) === controlKey(next))
        return
      const command: ControlPointCommand =
        next.kind === 'erg'
          ? { type: 'setTargetPower', watts: controlKey(next) }
          : { type: 'setSimulationGrade', slope: next.slope }
      try {
        const result = await procedure.run(command)
        if (result.success) {
          attempt.applied = next
        } else if (result.resultCode === 2 || result.resultCode === 3) {
          throw new UnsupportedTrainerError(
            result.resultCode === 2
              ? 'This trainer does not support the requested FTMS control.'
              : 'This trainer rejected the requested FTMS setting. End the Ride and check its supported range.',
          )
        } else {
          if (result.resultCode === 5) {
            attempt.applied = undefined
            if (!(await procedure.run({ type: 'requestControl' })).success) {
              throw new Error('Trainer control was lost.')
            }
          }
          await new Promise((resolve) => setTimeout(resolve, 250))
        }
      } catch (reason) {
        // After a missing indication, a late reply could otherwise confirm the wrong write.
        if (!stopping) await lost(attempt, id, reason, true)
        return
      }
    }
  }

  const link = {
    scan: () => radio.scan('trainer'),
    async connect(id: string, remembered = false) {
      if (stopping || current) throw new Error('A trainer connection is already active.')
      clearTimeout(retry)
      selected = id
      await open(id, remembered)
    },
    disconnect() {
      if (stopping) return stopping
      selected = undefined
      desired = undefined
      clearTimeout(retry)
      const attempt = current
      stopping = Promise.resolve()
        .then(async () => {
          if (attempt) {
            if (state === 'connected') {
              await attempt.pump
              try {
                await attempt.procedure?.run({ type: 'reset' })
              } catch {
                /* Link may already be gone. */
              }
            }
            await close(attempt)
            if (current === attempt) current = undefined
          }
          publish('disconnected')
        })
        .finally(() => {
          stopping = undefined
        })
      return stopping
    },
    getConnectionState: () => state,
    getError: () => error,
    subscribeConnectionState(listener) {
      states.add(listener)
      return () => {
        states.delete(listener)
      }
    },
    subscribeDistance(listener) {
      distance.add(listener)
      return () => {
        distance.delete(listener)
      }
    },
    subscribeTelemetry(listener) {
      samples.add(listener)
      return () => {
        samples.delete(listener)
      }
    },
    setControl(control) {
      desired = validControl(control)
      if (current && selected && state === 'connected') reconcile(current, selected)
    },
    useClock(now: () => number) {
      timestamp = now
    },
    getHeartRate: heartRate,
    setHeartRate(bpm?: number) {
      if (bpm === undefined) strap = undefined
      else if (usableHeartRate(bpm)) strap = { bpm, at: wallTime() }
    },
  } satisfies TrainerLink & {
    getError(): string | null
    useClock(now: () => number): void
    getHeartRate(): number | undefined
    setHeartRate(bpm?: number): void
  }
  return link
}

export type BluetoothTrainer = ReturnType<typeof createBluetoothTrainer>
