import { createNotices, lapBannerText, visibleLapTime } from './lapTimeBanner'
import { restoreProfile } from './profile'

it('honors Off, and shows every lap by default', () => {
  expect(visibleLapTime('all', [50, 48], undefined)).toBe(48)
  expect(visibleLapTime('off', [50, 48], null)).toBeUndefined()
})

it('only shows a PB when the lap beats saved and in-race times', () => {
  expect(visibleLapTime('personalBest', [49], null)).toBe(49)
  expect(visibleLapTime('personalBest', [49], undefined)).toBeUndefined()
  expect(visibleLapTime('personalBest', [50, 49], 49)).toBeUndefined()
  expect(visibleLapTime('personalBest', [48, 49], 50)).toBeUndefined()
  expect(visibleLapTime('personalBest', [50, 48], 49)).toBe(48)
})

it('defaults older profiles to Every lap and restores an explicit setting', () => {
  expect(restoreProfile({}).lapTimeDisplay).toBe('all')
  expect(restoreProfile({ lapTimeDisplay: 'off' }).lapTimeDisplay).toBe('off')
  expect(restoreProfile({ lapTimeDisplay: 'personalBest' }).lapTimeDisplay).toBe('personalBest')
})

it('says only what is known about a lap', () => {
  expect(lapBannerText(2, 213, 246, 206.4)).toBe('Lap 2 · 3:33.0 · 246 W · +6.6 s')
  expect(lapBannerText(3, 204.6, null, 206.4)).toBe('Lap 3 · 3:24.6 · −1.8 s')
  expect(lapBannerText(1, 59.96, 250, null)).toBe('Lap 1 · 1:00.0 · 250 W')
  expect(lapBannerText(1, 60, null, undefined)).toBe('Lap 1 · 1:00.0')
})

it('compares laps as they are shown', () => {
  // 3:33.0 and 3:32.9 are shown, though the times are only 0.02 s apart.
  expect(lapBannerText(2, 212.96, null, 212.94)).toBe('Lap 2 · 3:33.0 · +0.1 s')
  expect(lapBannerText(2, 212.96, null, 213.04)).toBe('Lap 2 · 3:33.0 · level')
})

it('names what the difference is from, when asked to', () => {
  expect(lapBannerText(2, 213, null, 206.4, 'your best')).toBe(
    'Lap 2 · 3:33.0 · +6.6 s on your best',
  )
  expect(lapBannerText(2, 213, null, 213, 'your best')).toBe(
    'Lap 2 · 3:33.0 · level with your best',
  )
  expect(lapBannerText(1, 60, null, null, 'your best')).toBe('Lap 1 · 1:00.0')
})

describe('notices', () => {
  const shown = (notices: ReturnType<typeof createNotices>, nowMs: number, blocked = false) =>
    notices.view(nowMs, blocked).shown?.text

  it('shows one at a time: a lap for five seconds, then a best for four', () => {
    const notices = createNotices()
    notices.offer('lap', 'lap', 0)
    notices.offer('best', 'best', 1_000)
    expect([0, 1_000, 4_999, 5_000, 8_999, 9_000].map((at) => shown(notices, at))).toEqual([
      'lap',
      'lap',
      'lap',
      'best',
      'best',
      undefined,
    ])
  })

  it('waits up to ten seconds for a Speed Trap card or pause menu, then drops it', () => {
    const notices = createNotices()
    notices.offer('best', 'first', 0)
    expect(shown(notices, 9_000, true)).toBeUndefined()
    expect(shown(notices, 9_900)).toBe('first')
    expect(shown(notices, 13_900)).toBeUndefined()
    notices.offer('best', 'second', 20_000)
    expect(shown(notices, 20_000, true)).toBeUndefined()
    expect(shown(notices, 30_000)).toBeUndefined()
  })

  it('shows an interrupted notice again if there was no time to read it, but announces it once', () => {
    const notices = createNotices()
    notices.offer('best', 'best', 0)
    const said = [
      notices.view(0, false),
      notices.view(1_000, true),
      notices.view(5_000, false),
      notices.view(8_900, true),
      notices.view(9_000, false),
    ].map((x) => x.said)
    // Unchanged text is not read out again; it is empty once the notice is gone.
    expect(said).toEqual(['best', 'best', 'best', '', ''])
  })
})
