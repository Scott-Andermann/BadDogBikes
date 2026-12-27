import { askBrowserToKeepStorage } from './storage'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

describe('asking the browser to keep this site’s storage', () => {
  it('asks once, however often it is called', () => {
    const persist = jest.fn(async () => true)
    const browser = { storage: { persist } }
    askBrowserToKeepStorage(browser)
    askBrowserToKeepStorage(browser)
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('does nothing, and does not throw, where the browser cannot', () => {
    expect(() => askBrowserToKeepStorage(undefined)).not.toThrow()
    expect(() => askBrowserToKeepStorage({})).not.toThrow()
    expect(() => askBrowserToKeepStorage({ storage: {} })).not.toThrow()
  })

  it('does not break when the browser says no, or fails', async () => {
    const unhandled = jest.fn()
    process.on('unhandledRejection', unhandled)
    expect(() => askBrowserToKeepStorage({ storage: { persist: async () => false } })).not.toThrow()
    expect(() =>
      askBrowserToKeepStorage({
        storage: {
          persist: async () => {
            throw new Error('denied')
          },
        },
      }),
    ).not.toThrow()
    expect(() =>
      askBrowserToKeepStorage({
        storage: {
          persist: () => {
            throw new Error('denied')
          },
        },
      }),
    ).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 10))
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
})
