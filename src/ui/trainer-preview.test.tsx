import { act } from 'react'
import { createRoot } from 'test-renderer'
import type { TrainerConnectionState } from '../core/trainer-link'
import * as simulator from '../core/trainer-simulator'
import { TrainerPreview } from './trainer-preview'

jest.mock('react-native', () => ({
  Pressable: 'Pressable',
  StyleSheet: { create: (styles: unknown) => styles },
  Text: 'Text',
  View: 'View',
}))

it('replays the trainer outage when a preview timer callback arrives late', async () => {
  jest.useFakeTimers()
  let nowMs = 0
  const readTime = jest.spyOn(performance, 'now').mockImplementation(() => nowMs)
  const states: TrainerConnectionState[] = []
  const createTrainer = simulator.createSimulatedTrainer
  jest.spyOn(simulator, 'createSimulatedTrainer').mockImplementation((clock, profile) => {
    const trainer = createTrainer(clock, profile)
    trainer.subscribeConnectionState((state) => states.push(state))
    return trainer
  })

  const root = createRoot({ textComponentTypes: ['Text'] })
  async function press(label: string) {
    const [button] = root.container.queryAll(
      (node) => node.type === 'Pressable' && node.props.accessibilityLabel === label,
    )
    if (!button) throw new Error(`Missing button: ${label}`)

    await act(async () => button.props.onPress())
  }

  try {
    await act(async () => root.render(<TrainerPreview onBack={() => undefined} />))
    await press('Disconnect / reconnect')
    await press('Connect')

    nowMs = 9000
    await act(async () => jest.advanceTimersToNextTimer())
    expect(states).toEqual(['connected'])

    nowMs = 16_000
    await act(async () => jest.advanceTimersToNextTimer())
    expect(states).toEqual(['connected', 'disconnected', 'connected'])

    await press('Disconnect')
    readTime.mockClear()
    await act(async () => jest.advanceTimersByTime(1000))
    expect(readTime).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    jest.restoreAllMocks()
    jest.useRealTimers()
  }
})
