import type { TrainerClock } from './trainer-link'

import { createSimulatedClock } from './simulated-clock'
import { createSimulatedTrainer } from './trainer-simulator'

test('replays the Simulated Trainer outage within a single time advance', async () => {
  const clock = createSimulatedClock()
  const trainer = createSimulatedTrainer(clock, 'disconnect-reconnect')
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer was not discovered')
  const states: [number, string][] = []
  const timestamps: number[] = []
  trainer.subscribeConnectionState((state) => states.push([clock.nowMs(), state]))
  trainer.subscribeTelemetry((sample) => timestamps.push(sample.timestampMs))
  await trainer.connect(device.id)

  clock.advanceBy(16_500)

  expect(states).toEqual([
    [0, 'connected'],
    [10_000, 'disconnected'],
    [15_000, 'connected'],
  ])
  expect(timestamps).toEqual([1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 15_000, 16_000])
  expect(clock.nowMs()).toBe(16_500)

  await trainer.disconnect()
  clock.advanceBy(1000)
  expect(timestamps).toHaveLength(11)
})

test('runs callbacks in due-time order and honors cancellation during a tick', () => {
  const clock = createSimulatedClock()
  const scheduler: TrainerClock = clock
  const calls: [string, number][] = []
  scheduler.every(1000, () => calls.push(['first', scheduler.nowMs()]))
  const cancel = scheduler.every(500, () => {
    calls.push(['second', scheduler.nowMs()])
    if (scheduler.nowMs() === 1000) cancel()
  })

  clock.advanceBy(2000)

  expect(calls).toEqual([
    ['second', 500],
    ['first', 1000],
    ['second', 1000],
    ['first', 2000],
  ])
})
