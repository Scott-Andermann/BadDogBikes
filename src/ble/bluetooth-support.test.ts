import { watchBluetoothIssue, type BluetoothIssue, type Page } from './bluetooth-support'

/** A page whose Bluetooth the test drives: availability answers, the adapter event and the "look again" moments. */
function fakePage(over: Partial<Page['navigator']> = {}, secure = true) {
  const handlers = new Set<() => void>()
  const rechecks = new Set<() => void>()
  const answers: Array<(available: boolean) => void> = []
  const bluetooth = {
    getAvailability: jest.fn(() => new Promise<boolean>((resolve) => answers.push(resolve))),
    addEventListener: (_type: 'availabilitychanged', h: () => void) => handlers.add(h),
    removeEventListener: (_type: 'availabilitychanged', h: () => void) => handlers.delete(h),
  }
  const page: Page = {
    navigator: {
      bluetooth,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      ...over,
    },
    isSecureContext: secure,
    onRecheck: (cb) => {
      rechecks.add(cb)
      return () => rechecks.delete(cb)
    },
  }
  return {
    page,
    bluetooth,
    /** Answers the oldest unanswered getAvailability() call. */
    answer: async (value: boolean) => {
      answers.shift()!(value)
      await Promise.resolve()
      await Promise.resolve()
    },
    /** Answers the newest one, so an older one can arrive late. */
    answerNewest: async (value: boolean) => {
      answers.pop()!(value)
      await Promise.resolve()
      await Promise.resolve()
    },
    adapterChanged: () => handlers.forEach((h) => h()),
    lookAgain: () => rechecks.forEach((h) => h()),
    listeners: () => handlers.size + rechecks.size,
  }
}

const watch = (page: Page) => {
  const seen: Array<BluetoothIssue | null> = []
  const stop = watchBluetoothIssue(page, (issue) => seen.push(issue))
  return { seen, stop }
}

describe('a page without Web Bluetooth', () => {
  const without = (over: Partial<Page['navigator']>, secure = true) => {
    const { page } = fakePage({ bluetooth: undefined, ...over }, secure)
    return watch(page).seen
  }

  test('on iPhone and on iPadOS (which says it is a Mac with a touch screen) points to the app, however the page is served', () => {
    expect(
      without({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/159',
        platform: 'iPhone',
        maxTouchPoints: 5,
      }),
    ).toEqual(['apple'])
    expect(
      without(
        {
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15',
          platform: 'MacIntel',
          maxTouchPoints: 5,
        },
        false,
      ),
    ).toEqual(['apple'])
  })

  test('a Mac without a touch screen is an ordinary unsupported browser', () => {
    expect(
      without({
        userAgent: 'Mozilla/5.0 (Macintosh) Version/18.0 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      }),
    ).toEqual(['browser'])
  })

  test('an insecure page is told apart from an unsupported browser', () => {
    expect(without({}, false)).toEqual(['insecure'])
    expect(without({ userAgent: 'Mozilla/5.0 Firefox/130' }, true)).toEqual(['browser'])
  })
})

describe('a page with Web Bluetooth', () => {
  test('says nothing while Bluetooth is available and names the problem when it is not', async () => {
    const f = fakePage()
    const { seen } = watch(f.page)
    expect(seen).toEqual([])
    await f.answer(false)
    expect(seen).toEqual(['unavailable'])
  })

  test('the message clears when Bluetooth comes back: by the adapter event, and by looking again after a settings change', async () => {
    const f = fakePage()
    const { seen } = watch(f.page)
    await f.answer(false)
    f.adapterChanged()
    await f.answer(true)
    expect(seen).toEqual(['unavailable', null])

    // Blocked in site settings: the adapter event never comes, but the rider comes back to the page.
    f.adapterChanged()
    await f.answer(false)
    f.lookAgain()
    await f.answer(true)
    expect(seen).toEqual(['unavailable', null, 'unavailable', null])
  })

  test('a slow older answer cannot undo a newer one', async () => {
    const f = fakePage()
    const { seen } = watch(f.page)
    f.adapterChanged() // a second question, while the first is still unanswered
    await f.answerNewest(true)
    await f.answer(false)
    expect(seen).toEqual([null])
  })

  test('a browser that cannot say, or fails to, is treated as available', async () => {
    const { page, bluetooth } = fakePage()
    bluetooth.getAvailability.mockRejectedValueOnce(new Error('nope'))
    const { seen } = watch(page)
    await Promise.resolve()
    await Promise.resolve()
    expect(seen).toEqual([])
    const noQuestion = fakePage()
    delete (noQuestion.bluetooth as { getAvailability?: unknown }).getAvailability
    expect(watch(noQuestion.page).seen).toEqual([])
  })

  test('stopping removes every listener and silences answers still on their way', async () => {
    const f = fakePage()
    const { seen, stop } = watch(f.page)
    expect(f.listeners()).toBe(2)
    stop()
    expect(f.listeners()).toBe(0)
    await f.answer(false)
    expect(seen).toEqual([])
  })
})
