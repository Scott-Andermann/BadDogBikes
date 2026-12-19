import type { TrainerClock, TrainerLink, TrainerTelemetry } from './trainer-link'
import { createSimulatedTrainer } from './trainer-simulator'

const clock: TrainerClock = {
  nowMs: () => Date.now(),
  every(intervalMs, callback) {
    const timer = setInterval(callback, intervalMs)
    return () => clearInterval(timer)
  },
}

beforeEach(() => jest.useFakeTimers({ now: 40_000 }))
afterEach(() => jest.useRealTimers())

async function connect(link: TrainerLink) {
  const [device] = await link.scan()
  if (!device) throw new Error('No simulated trainer found')
  await link.connect(device.id)
}

test('streams timestamped telemetry that follows changes to the desired ERG target', async () => {
  const link: TrainerLink = createSimulatedTrainer(clock, 'perfect')
  const samples: TrainerTelemetry[] = []
  const unsubscribe = link.subscribeTelemetry((sample) => samples.push(sample))
  await connect(link)
  link.setControl({ kind: 'erg', watts: 220 })
  jest.advanceTimersByTime(1000)
  link.setControl({ kind: 'erg', watts: 140 })
  jest.advanceTimersByTime(1000)
  unsubscribe()
  jest.advanceTimersByTime(1000)
  expect(link.getConnectionState()).toBe('connected')
  expect(samples).toEqual([
    { timestampMs: 41_000, powerWatts: 220, cadenceRpm: 90 },
    { timestampMs: 42_000, powerWatts: 140, cadenceRpm: 90 },
  ])
  await link.disconnect()
})

test('in slope mode the rider aims for the target on screen, and ERG takes over from it', async () => {
  const link = createSimulatedTrainer(clock, 'perfect')
  const watts: number[] = []
  link.subscribeTelemetry(({ powerWatts }) => watts.push(powerWatts))
  await connect(link)
  link.cue({ targetWatts: 200, planWatts: 200 })
  link.setControl({ kind: 'slope', slope: 0.05 })
  jest.advanceTimersByTime(1000)
  link.setControl({ kind: 'erg', watts: 100 })
  jest.advanceTimersByTime(1000)
  expect(watts).toEqual([200, 100])
  await link.disconnect()
})

test.each([
  ['fading', 168, 120, 90],
  ['cadence-collapse', 200, 200, 45],
] as const)(
  '%s produces a distinct rider failure after 30 seconds',
  async (profile, midwayWatts, powerWatts, cadenceRpm) => {
    const link = createSimulatedTrainer(clock, profile)
    const samples: TrainerTelemetry[] = []
    link.subscribeTelemetry((sample) => samples.push(sample))
    await connect(link)
    link.setControl({ kind: 'erg', watts: 200 })
    jest.advanceTimersByTime(15_000)
    expect(samples.at(-1)?.powerWatts).toBe(midwayWatts)
    jest.advanceTimersByTime(15_000)
    expect(samples[0]).toMatchObject({ powerWatts: 200, cadenceRpm: 90 })
    expect(samples.at(-1)).toMatchObject({ powerWatts, cadenceRpm })
    await link.disconnect()
  },
)

test('a scheduled outage suspends samples, then restores the latest target', async () => {
  const link = createSimulatedTrainer(clock, 'disconnect-reconnect')
  const states: string[] = []
  const samples: TrainerTelemetry[] = []
  link.subscribeConnectionState((state) => states.push(state))
  link.subscribeTelemetry((sample) => samples.push(sample))
  await connect(link)
  link.setControl({ kind: 'erg', watts: 200 })
  jest.advanceTimersByTime(10_000)
  expect(link.getConnectionState()).toBe('disconnected')
  expect(samples.at(-1)?.timestampMs).toBe(49_000)
  link.setControl({ kind: 'erg', watts: 240 })
  jest.advanceTimersByTime(5000)
  expect(states).toEqual(['connected', 'disconnected', 'connected'])
  expect(samples).toHaveLength(10)
  expect(samples.at(-1)).toMatchObject({ timestampMs: 55_000, powerWatts: 240 })
  await link.disconnect()
})

test('manual disconnect during an outage cancels automatic reconnect', async () => {
  const link = createSimulatedTrainer(clock, 'disconnect-reconnect')
  const samples: TrainerTelemetry[] = []
  link.subscribeTelemetry((sample) => samples.push(sample))
  await connect(link)
  jest.advanceTimersByTime(10_000)
  await link.disconnect()
  jest.advanceTimersByTime(10_000)
  expect(link.getConnectionState()).toBe('disconnected')
  expect(samples).toHaveLength(9)
  await connect(link)
  await connect(link)
  jest.advanceTimersByTime(1000)
  expect(samples).toHaveLength(10)
  await link.disconnect()
  expect(jest.getTimerCount()).toBe(0)
})

test('disconnecting from a connection listener supersedes the connected notification', async () => {
  const link = createSimulatedTrainer(clock, 'disconnect-reconnect')
  const states: string[] = []
  const samples: TrainerTelemetry[] = []
  await connect(link)
  jest.advanceTimersByTime(10_000)

  link.subscribeConnectionState((state) => {
    if (state === 'connected') void link.disconnect()
  })
  link.subscribeConnectionState((state) => {
    states.push(state)
    expect(link.getConnectionState()).toBe(state)
  })
  link.subscribeTelemetry((sample) => samples.push(sample))

  jest.advanceTimersByTime(10_000)

  expect(states).toEqual(['disconnected'])
  expect(samples).toEqual([])
})
