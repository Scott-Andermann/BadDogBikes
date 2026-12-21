import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { useTrapSounds } from './useTrapSounds'

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({ remove: jest.fn() })),
  setAudioModeAsync: jest.fn(async () => {}),
}))

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useEffect: jest.fn(),
  useRef: (current: unknown) => ({ current }),
  useState: (initialize: () => unknown) => [initialize()],
}))

const originalPlatform = Platform.OS

afterEach(() => {
  Platform.OS = originalPlatform
  jest.clearAllMocks()
})

it.each([
  ['ios', true, true, false],
  ['ios', true, false, true],
  ['android', true, true, true],
  ['ios', false, false, false],
] as const)('configures trap audio on %s with sounds=%s and voice=%s only when allowed', (
  platform, enabled, voice, expected,
) => {
  Platform.OS = platform
  useTrapSounds(enabled, voice)
  const cleanup = jest.mocked(useEffect).mock.calls[0]![0]()
  try {
    if (expected) {
      expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ playsInSilentMode: false }))
      expect(createAudioPlayer).toHaveBeenCalled()
    } else {
      expect(setAudioModeAsync).not.toHaveBeenCalled()
      expect(createAudioPlayer).not.toHaveBeenCalled()
    }
  } finally {
    cleanup?.()
  }
})
