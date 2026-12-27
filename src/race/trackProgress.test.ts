import { createChallenge, takeShortcut, type ChallengeState } from '../game/challengeSim'
import { pedalStep } from '../game/testRide'
import {
  advanceTrack,
  offerShortcut,
  rivalMeters,
  shortcutView,
  slopeAt,
  startTrack,
  takeLane,
  track,
  type TrackLayout,
  type TrackState,
} from './trackProgress'

// Lap of 2000 m with one Shortcut replacing the 340 m of road between 400 m and 740 m.
const layout: TrackLayout = {
  lapMeters: 2000,
  shortcuts: [
    {
      id: 'slag-bridge',
      entryMeters: 400,
      exitMeters: 740,
      lengthMeters: 270,
      slopes: [0, 0.1, -0.1, 0],
    },
  ],
}

const challenge = (over: Partial<ChallengeState> = {}): ChallengeState => ({
  ...createChallenge({
    planWatts: 250,
    ftp: 260,
    durationS: 60,
    shortcuts: [],
    burstMultiplier: 1,
    firstShortcutDouble: false,
    rivalPace: 1,
    rivalQuirk: 'steady',
  }),
  ...over,
})
const at = (dogMeters: number, over: Partial<TrackState> = {}): TrackState => ({
  ...startTrack(),
  speed: 1,
  dogMeters,
  ...over,
})

describe('track progress', () => {
  it('never jumps: not at a new Challenge, nor when a Shortcut starts, ends, or outlasts its Challenge', () => {
    let state = at(330)
    let s = challenge({ durationS: 24 })
    let challenges = 1
    let rode = false
    for (let i = 0; i < 600; i++) {
      const before = state
      const next = pedalStep(s, 0.1, { pedaling: true })
      state = advanceTrack(state, 0.1, next.groundSpeed)
      ;({ s, state } = offerShortcut(next, state, layout, 1))
      const taken = takeShortcut(s)
      if (taken !== s) {
        state = takeLane(state)
        s = taken
      }
      if (state.lane) rode = true
      if (s.t >= s.durationS) {
        s = challenge({ durationS: 24 })
        challenges++
      }
      const moved = state.dogMeters - before.dogMeters
      expect(moved).toBeGreaterThan(0)
      expect(moved).toBeLessThan(0.1 * track.metersPerSecond * 1.5)
    }
    expect(rode).toBe(true)
    expect(challenges).toBeGreaterThan(1)
    expect(state.lane).toBeNull()
  })

  it('places the rival by the sim gap, scaled, from where the Dog is on the main road', () => {
    expect(rivalMeters(at(50), challenge({ dogDist: 10, rivalDist: 12 }))).toBe(66)
  })
})

describe('Shortcut corners', () => {
  it('offers a Shortcut only once the Dog is within one window of the fork, until the Dog reaches it', () => {
    expect(offerShortcut(challenge(), at(200), layout, 2).s.shortcuts).toHaveLength(0)
    const near = offerShortcut(challenge({ t: 5 }), at(330), layout, 2) // 70 m away at 14 m/s: 5 s
    expect(near.s.shortcuts).toMatchObject([{ opensAt: 5, closesAt: 10 }])
    expect(shortcutView(near.s, near.state)).toEqual({ shortcut: 'open', index: 0 })
  })

  it('lasts 20 to 30 s, about as long as the ride to the far end', () => {
    const { duration } = offerShortcut(challenge(), at(330), layout, 2).s.shortcuts[0]!
    expect(duration).toBeGreaterThanOrEqual(20)
    expect(duration).toBeLessThanOrEqual(30)
    const long: TrackLayout = {
      lapMeters: 5000,
      shortcuts: [{ id: 'x', entryMeters: 400, exitMeters: 2400, lengthMeters: 1500, slopes: [0] }],
    }
    expect(offerShortcut(challenge(), at(330), long, 2).s.shortcuts[0]!.duration).toBe(30)
  })

  it('does not offer the same corner twice, beyond the Rig budget, or too late to ride it', () => {
    const once = offerShortcut(challenge(), at(330), layout, 2)
    const closed = { ...once.s, t: 11 } // window closed untaken, Dog not yet past the fork
    const again = offerShortcut(closed, { ...once.state, dogMeters: 350 }, layout, 2)
    expect(again.s.shortcuts).toHaveLength(1)
    expect(shortcutView(again.s, again.state).shortcut).toBe('none')
    expect(
      offerShortcut(closed, { ...once.state, dogMeters: 2330 }, layout, 1).s.shortcuts,
    ).toHaveLength(1)
    expect(
      offerShortcut(closed, { ...once.state, dogMeters: 2330 }, layout, 2).s.shortcuts,
    ).toHaveLength(2)
    expect(offerShortcut(challenge({ t: 50 }), at(330), layout, 2).s.shortcuts).toHaveLength(0)
  })

  it('closes an open Shortcut once the Dog rides past the fork, so it cannot be taken from behind', () => {
    const offered = offerShortcut(challenge({ t: 5 }), at(330), layout, 2)
    const passed = offerShortcut(
      { ...offered.s, t: 6 },
      { ...offered.state, dogMeters: 420 },
      layout,
      2,
    )
    expect(shortcutView(passed.s, passed.state).shortcut).toBe('none')
    expect(takeShortcut(passed.s).active).toBeNull()
  })

  it('skips a fork too close to react to', () => {
    expect(offerShortcut(challenge(), at(380), layout, 2).s.shortcuts).toHaveLength(0)
  })

  it('feels the hill only while riding the Shortcut, not on the road beside it or before the fork', () => {
    const lane = takeLane(offerShortcut(challenge(), at(330), layout, 2).state).lane
    const riding = (dogMeters: number) => slopeAt(at(dogMeters, { lane }), layout)
    expect([riding(390), riding(410), riding(500), riding(600), riding(739)]).toEqual([
      0, 0, 0.1, -0.1, 0,
    ])
    expect(slopeAt(at(500), layout)).toBe(0)
  })
})
