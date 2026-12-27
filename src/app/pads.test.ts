import { Platform } from 'react-native'

/** The switch as a bundle would see it: it is decided once, when the module loads. */
function padsIn(os: typeof Platform.OS, dev: boolean, flag?: string): boolean {
  const globals = globalThis as unknown as { __DEV__: boolean }
  const before = { os: Platform.OS, dev: globals.__DEV__, flag: process.env.EXPO_PUBLIC_PADS }
  let allowed = false
  try {
    globals.__DEV__ = dev
    if (flag === undefined) delete process.env.EXPO_PUBLIC_PADS
    else process.env.EXPO_PUBLIC_PADS = flag
    jest.isolateModules(() => {
      require('react-native').Platform.OS = os
      allowed = require('./pads').padsAllowed
    })
  } finally {
    Platform.OS = before.os
    globals.__DEV__ = before.dev
    if (before.flag === undefined) delete process.env.EXPO_PUBLIC_PADS
    else process.env.EXPO_PUBLIC_PADS = before.flag
  }
  return allowed
}

it('lets a development build ride on the pads', () => {
  expect(padsIn('ios', true)).toBe(true)
})

it('switches them on in a web export that asked for them', () => {
  expect(padsIn('web', false, '1')).toBe(true)
})

it('leaves them off in a web export that did not ask with exactly 1', () => {
  expect(padsIn('web', false)).toBe(false)
  expect(padsIn('web', false, 'true')).toBe(false)
  expect(padsIn('web', false, '0')).toBe(false)
})

it('never switches them on in a preview or production app, whatever the flag says', () => {
  expect(padsIn('ios', false, '1')).toBe(false)
  expect(padsIn('android', false, '1')).toBe(false)
})
