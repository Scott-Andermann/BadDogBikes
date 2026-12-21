import { AccessibilityInfo, AppState } from 'react-native'
import { observeReducedMotion } from './useReducedMotion'

afterEach(() => jest.restoreAllMocks())

test('publishes live changes and refreshes on resume without reviving stale reads', async () => {
  let resolveInitial!: (enabled: boolean) => void
  const read = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockReturnValueOnce(new Promise((resolve) => { resolveInitial = resolve }))
    .mockResolvedValueOnce(false)
  const removeMotion = jest.fn()
  const removeAppState = jest.fn()
  const motion = jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: removeMotion })
  const appState = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: removeAppState })
  const publish = jest.fn()
  const stop = observeReducedMotion(publish)
  const [motionEvent, changeMotion] = motion.mock.calls[0]!
  const [appStateEvent, changeAppState] = appState.mock.calls[0]!
  expect(motionEvent).toBe('reduceMotionChanged')
  expect(appStateEvent).toBe('change')

  changeMotion(true)
  resolveInitial(false)
  await Promise.resolve()
  expect(publish.mock.calls).toEqual([[true]])

  changeAppState('background')
  expect(read).toHaveBeenCalledTimes(1)
  changeAppState('active')
  await Promise.resolve()
  expect(publish.mock.calls).toEqual([[true], [false]])

  let resolveResume!: (enabled: boolean) => void
  read.mockReturnValueOnce(new Promise((resolve) => { resolveResume = resolve }))
  changeAppState('active')
  stop()
  resolveResume(true)
  await Promise.resolve()
  expect(publish.mock.calls).toEqual([[true], [false]])
  expect(removeMotion).toHaveBeenCalledTimes(1)
  expect(removeAppState).toHaveBeenCalledTimes(1)
})
