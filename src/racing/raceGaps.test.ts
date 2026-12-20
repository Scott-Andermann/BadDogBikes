import { createRaceGaps } from './raceGaps'
import { createRace, type Racer, type RaceState } from './raceSim'

/** Racers at the given meters; `finished` holds finish times by the same index. */
const at = (t: number, meters: number[], finished: (number | null)[] = []): RaceState => {
  const r = createRace(1000, 1)
  return {
    ...r,
    t,
    racers: r.racers
      .slice(0, meters.length)
      .map((x, i) => ({ ...x, meters: meters[i]!, finishedAt: finished[i] ?? null })),
  }
}

describe('seconds behind the leader', () => {
  it('counts from when the front passed the same spot, even after the lead changes', () => {
    const gaps = createRaceGaps()
    gaps.record(at(0, [0, 0, 0]))
    gaps.record(at(10, [100, 80, 50]))
    gaps.record(at(20, [150, 200, 100]))
    expect(gaps.behind(at(20, [150, 200, 100]))).toEqual([0, 0, 10])
    gaps.record(at(30, [200, 300, 100]))
    // The last Racer has stopped, so its gap grows with the clock.
    expect(gaps.behind(at(30, [200, 300, 100]))).toEqual([0, 10, 20])
  })

  it('uses finish times once Racers are over the line', () => {
    const gaps = createRaceGaps()
    gaps.record(at(90, [900, 1000, 800]))
    gaps.record(at(100, [1010, 1100, 900], [99, 90]))
    expect(gaps.behind(at(100, [1010, 1100, 900], [99, 90]))).toEqual([0, 9, 10])
  })

  it('counts Time Penalties, so the first across the line can be behind', () => {
    const r = at(100, [1010, 1100, 900], [99, 90])
    const penalty = { index: 0, cleared: false, penaltySeconds: 12, speedKmh: 40, at: 50 }
    const [dog, first, riding] = r.racers as [Racer, Racer, Racer]
    const late = { ...first, traps: { ...first.traps, results: [penalty] } }
    const gaps = createRaceGaps()
    gaps.record(at(85, [900, 900, 800]))
    gaps.record(at(90, [950, 1000, 850]))
    // The Dog wins on 99 s; the first across has 90 + 12 = 102 s.
    const behind = gaps.behind({ ...r, racers: [dog, late, riding] })
    expect(behind).toEqual([0, 3, 6])
  })
})
