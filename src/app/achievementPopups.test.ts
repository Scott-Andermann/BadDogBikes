import { createAchievementPopups, popupMs } from './achievementPopups'

describe('Achievement pop-ups', () => {
  it('shows one at a time, each for its full time', () => {
    const popups = createAchievementPopups()
    popups.offer(['wipeout', 'first-corner'])
    expect(popups.view(0, false)).toBe('wipeout')
    expect(popups.view(popupMs - 1, false)).toBe('wipeout')
    expect(popups.view(popupMs, false)).toBe('first-corner')
    expect(popups.view(2 * popupMs, false)).toBeNull()
  })

  it('waits behind a corner for as long as it takes', () => {
    const popups = createAchievementPopups()
    popups.offer(['wipeout'])
    expect(popups.view(0, true)).toBeNull()
    expect(popups.view(600_000, true)).toBeNull()
    expect(popups.view(600_100, false)).toBe('wipeout')
  })

  it('comes back if it was covered before it could be read, and not after', () => {
    const popups = createAchievementPopups()
    popups.offer(['wipeout'])
    popups.view(0, false)
    expect(popups.view(500, true)).toBeNull()
    expect(popups.view(3000, false)).toBe('wipeout')
    expect(popups.view(5500, true)).toBeNull()
    expect(popups.view(6000, false)).toBeNull()
  })

  it('does not repeat on the summary what the Ride showed, but does show what it could not', () => {
    const popups = createAchievementPopups()
    popups.offer(['wipeout', 'first-corner'])
    popups.view(0, false)
    popups.view(popupMs, true)
    popups.offer(['first-corner', 'wipeout', 'last'])
    expect(popups.view(20_000, false)).toBe('first-corner')
    expect(popups.view(20_000 + popupMs, false)).toBe('last')
    expect(popups.view(20_000 + 2 * popupMs, false)).toBeNull()
  })
})
