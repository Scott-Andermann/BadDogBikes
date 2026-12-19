import { describe, expect, it } from 'vitest'
import { spokenCard } from './cardCommand'

describe('voice card commands', () => {
  it('plays the named card, including the ways recognizers write it down', () => {
    expect(spokenCard('okay play aero tuck', ['slipstream', 'aero'])).toBe('aero')
    expect(spokenCard('Play arrow', ['slipstream', 'aero'])).toBe('aero')
    expect(spokenCard('play slip stream', ['slipstream', 'aero'])).toBe('slipstream')
    expect(spokenCard('Play auto-pilot!', ['autopilot', 'aero'])).toBe('autopilot')
  })

  it('needs the word "play", so talking about a card does not use it', () => {
    expect(spokenCard('that aero card is great', ['aero'])).toBeNull()
    expect(spokenCard('aero', ['aero'])).toBeNull()
    expect(spokenCard('display aero', ['aero'])).toBeNull()
  })

  it('never plays a card that is not in hand', () => {
    expect(spokenCard('play rocket bone', ['aero', 'slipstream'])).toBeNull()
    expect(spokenCard('play some music', ['aero'])).toBeNull()
  })

  it('takes "play card" only when there is one card it could mean', () => {
    expect(spokenCard('play card', ['rocket-bone'])).toBe('rocket-bone')
    expect(spokenCard('play card', ['rocket-bone', 'aero'])).toBeNull()
  })

  it('follows the latest command when the rider changes their mind', () => {
    expect(spokenCard('play aero no wait play rocket', ['aero', 'rocket-bone'])).toBe('rocket-bone')
  })
})
