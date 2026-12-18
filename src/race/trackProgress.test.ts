import { describe, expect, it } from 'vitest'
import { createChallenge, stepChallenge, takeShortcut, type ChallengeState } from '../game/challengeSim'
import {
  advanceTrack, challengeSpeed, lapOf, lapsExpected, mainEquivalent, offerShortcut, rivalMeters,
  shortcutView, startTrack, syncLane, type TrackLayout, type TrackState,
} from './trackProgress'

// Lap of 500 m with one Shortcut cutting the corner between 100 m and 160 m in 40 m.
const layout: TrackLayout = { lapMeters: 500, shortcuts: [{ id: 'slag-bridge', entryMeters: 100, exitMeters: 160, lengthMeters: 40 }] }

const challenge = (over: Partial<ChallengeState> = {}): ChallengeState => ({
  ...createChallenge({
    planWatts: 250, ftp: 260, durationS: 60, shortcuts: [], burstMultiplier: 1,
    firstShortcutDouble: false, rivalPace: 1, rivalQuirk: 'steady',
  }),
  ...over,
})

describe('track progress', () => {
  it('rides one lap per 10 ridden minutes at target', () => {
    let state = startTrack()
    for (let i = 0; i < 100; i++) state = advanceTrack(state, layout, 0.1, 1)
    expect(state.dogMeters).toBeCloseTo(500, 5)
    expect(lapOf(state.dogMeters, layout)).toBe(2)
  })

  it('a 45 minute Ride shows 4 to 5 laps', () => {
    expect(lapsExpected(45)).toBeGreaterThanOrEqual(4)
    expect(lapsExpected(45)).toBeLessThanOrEqual(5)
  })

  it('never moves backward when a new Challenge resets the sim distances', () => {
    let state: TrackState = { ...startTrack(), dogMeters: 300 }
    let s = challenge()
    const seen = [state.dogMeters]
    for (let i = 0; i < 20; i++) {
      const next = stepChallenge(s, 0.5, { pedaling: true })
      state = advanceTrack(state, layout, 0.5 / 60, challengeSpeed(s, next))
      s = next
      seen.push(state.dogMeters)
    }
    s = challenge() // next Challenge: dogDist back to 0
    const next = stepChallenge(s, 0.5, { pedaling: true })
    state = advanceTrack(state, layout, 0.5 / 60, challengeSpeed(s, next))
    seen.push(state.dogMeters)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]!)
  })

  it('places the rival by the sim gap, scaled, from where the Dog is on the main road', () => {
    const s = challenge({ dogDist: 10, rivalDist: 12 })
    expect(rivalMeters({ ...startTrack(), dogMeters: 50 }, s)).toBe(66)
  })
})

describe('Shortcut corners', () => {
  const mps = 4

  it('offers a Shortcut only once the Dog is within one window of a corner entry', () => {
    const far = offerShortcut(challenge(), { ...startTrack(), dogMeters: 40 }, layout, 2, mps, () => 0)
    expect(far.s.shortcuts).toHaveLength(0)
    const near = offerShortcut(challenge({ t: 5 }), { ...startTrack(), dogMeters: 80 }, layout, 2, mps, () => 0)
    expect(near.s.shortcuts).toEqual([{ opensAt: 5, closesAt: 10, duration: 20 }])
    expect(shortcutView(near.s, near.state)).toEqual({ shortcut: 'open', index: 0, remainingS: 5 })
  })

  it('does not offer the same corner twice or beyond the Rig budget', () => {
    const once = offerShortcut(challenge(), { ...startTrack(), dogMeters: 80 }, layout, 2, mps, () => 0)
    const passed = { ...once.s, t: 11 } // window closed untaken, Dog not yet past entry
    const again = offerShortcut(passed, { ...once.state, dogMeters: 95 }, layout, 2, mps, () => 0)
    expect(again.s.shortcuts).toHaveLength(1)
    expect(shortcutView(again.s, again.state).shortcut).toBe('none')
    const nextLap = offerShortcut(passed, { ...once.state, dogMeters: 585 }, layout, 1, mps, () => 0)
    expect(nextLap.s.shortcuts).toHaveLength(1)
  })

  it('closes an open Shortcut once the Dog rides past its entry, so it cannot be taken from behind', () => {
    const offered = offerShortcut(challenge({ t: 5 }), { ...startTrack(), dogMeters: 80 }, layout, 2, mps, () => 0)
    // The Dog sprinted: 1 s into a 5 s window it is already 20 m past the entry.
    const passed = offerShortcut({ ...offered.s, t: 6 }, { ...offered.state, dogMeters: 120 }, layout, 2, mps, () => 0)
    expect(shortcutView(passed.s, passed.state).shortcut).toBe('none')
    expect(takeShortcut(passed.s).active).toBeNull()
  })

  it('skips a corner too close to react to, such as one starting just after a Shortcut exit', () => {
    const tight: TrackLayout = { lapMeters: 500, shortcuts: [
      { id: 'a', entryMeters: 100, exitMeters: 160, lengthMeters: 40 },
      { id: 'b', entryMeters: 163, exitMeters: 230, lengthMeters: 50 },
    ] }
    const justOut = offerShortcut(challenge(), { ...startTrack(), dogMeters: 160 }, tight, 2, mps, () => 0)
    expect(justOut.s.shortcuts).toHaveLength(0)
  })

  it('rides the Shortcut to its exit and rejoins the main road ahead, never behind', () => {
    const offered = offerShortcut(challenge(), { ...startTrack(), dogMeters: 80 }, layout, 1, mps, () => 0)
    let s = takeShortcut(offered.s)
    let state = syncLane(offered.state, s)
    expect(shortcutView(s, state)).toMatchObject({ shortcut: 'riding', index: 0 })

    s = { ...s, t: s.active!.until - 0.001 }
    state = syncLane(state, s)
    expect(state.lane!.meters).toBeCloseTo(40, 1) // nearly at the far end of the 40 m Shortcut
    expect(mainEquivalent(state)).toBeCloseTo(160, 0)

    s = { ...s, t: s.active!.until, active: null }
    state = syncLane(state, s)
    expect(state.lane).toBeNull()
    expect(state.dogMeters).toBe(160)
  })

  it('reaches the entry along the main road before climbing onto the Shortcut', () => {
    const offered = offerShortcut(challenge(), { ...startTrack(), dogMeters: 80 }, layout, 1, mps, () => 0)
    const s = takeShortcut(offered.s)
    const early = syncLane(syncLane(offered.state, s), { ...s, t: s.t + 2 })
    // 20 m approach + 40 m Shortcut over 20 s: after 2 s, 6 m along, still 14 m before the entry.
    expect(early.lane!.meters).toBeCloseTo(-14, 5)
    expect(early.dogMeters).toBeCloseTo(86, 5)
  })
})
