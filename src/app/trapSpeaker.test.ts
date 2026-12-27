import type { RouteLayout } from '../race/routes'
import { startRoute, type RouteState } from '../route/routeSim'
import type { TrapCue } from '../route/trapCues'
import { createTrapSpeaker } from './trapSpeaker'

const layout: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  lengthMeters: 800,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: 80 }, () => 0),
  traps: [300, 364, 500].map((cornerMeters, i) => ({
    id: `t${i}`,
    brakeMeters: cornerMeters - 60,
    cornerMeters,
    exitMeters: cornerMeters + 15,
    targetKmh: 17,
  })),
}
const passed = (index: number) => ({ index, cleared: true, spill: null, speedKmh: 16, at: 50 })
/** Riding too fast at `meters`, with the first `next` traps cleared. */
const at = (meters: number, next: number): RouteState => ({
  ...startRoute(layout, { ftp: 250, riderKg: 75 }),
  meters,
  speed: 8,
  traps: { next, brakingSince: null, results: Array.from({ length: next }, (_, i) => passed(i)) },
})

describe('the Speed Trap speaker', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  const setUp = () => {
    const played: TrapCue[] = []
    return { played, speaker: createTrapSpeaker((cue) => played.push(cue)) }
  }

  it('plays a result first, and the next close trap once that has been heard', () => {
    const { played, speaker } = setUp()
    speaker.hear(at(260, 0))
    expect(played).toEqual(['upcoming'])
    jest.advanceTimersByTime(3000)
    speaker.hear(at(330, 1))
    speaker.hear(at(330.8, 1))
    expect(played).toEqual(['upcoming', 'cleared'])
    jest.advanceTimersByTime(1000)
    expect(played).toEqual(['upcoming', 'cleared', 'upcoming'])
  })

  it('stays silent while closed, never catches up, and plays the next cue after it opens', () => {
    const { played, speaker } = setUp()
    speaker.open(false)
    speaker.hear(at(260, 0))
    speaker.open(true)
    speaker.hear(at(261, 0))
    jest.advanceTimersByTime(5000)
    expect(played).toEqual([])
    speaker.hear(at(301, 1))
    expect(played).toEqual(['cleared'])
  })

  it('drops a cue still waiting its turn when it closes', () => {
    const { played, speaker } = setUp()
    speaker.hear(at(260, 0))
    jest.advanceTimersByTime(3000)
    speaker.hear(at(330, 1))
    speaker.open(false)
    speaker.open(true)
    jest.advanceTimersByTime(5000)
    expect(played).toEqual(['upcoming', 'cleared'])
  })
})
