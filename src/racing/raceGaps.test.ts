import { createRaceGaps } from './raceGaps'
import { createRace, type RaceState } from './raceSim'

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
})
