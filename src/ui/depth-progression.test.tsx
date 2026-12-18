import { act } from 'react'
import { Alert } from 'react-native'
import { createRoot } from 'test-renderer'
import App from '../../App'

jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Image: 'Image',
  Pressable: 'Pressable',
  SafeAreaView: 'SafeAreaView',
  ScrollView: 'ScrollView',
  StatusBar: 'StatusBar',
  StyleSheet: { create: (styles: unknown) => styles },
  Text: 'Text',
  View: 'View',
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
}))

it('retains a Boss unlock across navigation and keeps Rewards without unlocking on Forfeit', async () => {
  jest.useFakeTimers()
  let nowMs = 0
  jest.spyOn(performance, 'now').mockImplementation(() => nowMs)
  const root = createRoot({ textComponentTypes: ['Text'] })

  function button(label: string) {
    const [match] = root.container.queryAll(
      (node) => node.type === 'Pressable' && node.props.accessibilityLabel === label,
    )
    if (!match) throw new Error(`Missing button: ${label}`)
    return match.props
  }

  async function press(label: string) {
    await act(async () => button(label).onPress())
  }

  try {
    await act(async () => root.render(<App />))
    await press('Set up a simulated Ride')
    expect(button('Increase Depth').disabled).toBe(true)
    await press('Start Ride')
    nowMs += 45 * 60_000
    await act(async () => jest.advanceTimersToNextTimer())
    expect(
      root.container.queryAll(
        (node) => node.type === 'Text' && node.props.children === 'Depth 2 unlocked',
      ),
    ).toHaveLength(1)
    await press('Back to Plan')
    await press('Back to home')
    await press('Set up a simulated Ride')
    expect(button('Increase Depth').disabled).toBe(false)
    await press('Increase Depth')
    expect(button('Increase Depth').disabled).toBe(true)
    await press('Start Ride')
    nowMs += 44 * 60_000
    await act(async () => jest.advanceTimersToNextTimer())
    await press('Forfeit')
    const confirm = jest
      .mocked(Alert.alert)
      .mock.calls[0]?.[2]?.find((choice) => choice.text === 'Forfeit')
    if (!confirm?.onPress) throw new Error('Missing Forfeit confirmation')
    await act(async () => confirm.onPress?.())
    expect(
      root.container.queryAll((node) => node.props.accessibilityLabel === 'Bones, 28'),
    ).toHaveLength(1)
    expect(
      root.container.queryAll(
        (node) => node.type === 'Text' && node.props.children === 'Depth unchanged',
      ),
    ).toHaveLength(1)
    await press('Back to Plan')
    expect(button('Increase Depth').disabled).toBe(true)
    await press('Threshold')
    expect(button('Decrease Depth').disabled).toBe(true)
    expect(button('Increase Depth').disabled).toBe(true)
  } finally {
    await act(async () => root.unmount())
    jest.restoreAllMocks()
    jest.useRealTimers()
  }
})
