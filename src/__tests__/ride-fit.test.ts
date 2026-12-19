import FitParser from 'fit-file-parser'
import { buildRideFit } from '../core/ride-fit'

const start = Date.UTC(2026, 11, 18, 9, 30)
const decoder = new FitParser({ force: false, strict: true, mode: 'list' })

describe('buildRideFit', () => {
  it('re-anchors a relative clock and sorts samples so the decoded Ride starts at the real start', async () => {
    const { bytes } = buildRideFit(start, [
      { timestampMs: 5000, powerWatts: 200, cadenceRpm: 90 },
      { timestampMs: 0, powerWatts: 150, cadenceRpm: 80 },
    ])
    const fit = await decoder.parseAsync(Uint8Array.from(bytes).buffer)
    expect((fit.records ?? []).map(({ timestamp, power }) => [timestamp, power])).toEqual([
      [new Date('2026-12-18T09:30:00.000Z'), 150],
      [new Date('2026-12-18T09:30:05.000Z'), 200],
    ])
  })

  it('names the file after the Ride date and keeps a one-sample Ride valid', () => {
    const fit = buildRideFit(start, [{ timestampMs: 0, powerWatts: 100, cadenceRpm: 70 }])
    expect(fit.fileName).toBe('badDogBikes-2026-12-18.fit')
  })

  it('stops the timer during a pause, and leaves the pause out of the riding time', async () => {
    const at = (timestampMs: number) => ({ timestampMs, powerWatts: 200, cadenceRpm: 90 })
    const { bytes } = buildRideFit(
      start,
      [at(1000), at(10_000), at(611_000), at(620_000)],
      [{ startMs: 10_500, endMs: 610_500 }],
    )
    const fit = await decoder.parseAsync(Uint8Array.from(bytes).buffer)
    expect(fit.sessions?.[0]).toMatchObject({ total_elapsed_time: 619, total_timer_time: 19 })
    expect(fit.activity).toMatchObject({ total_timer_time: 19 })
    const timer = (fit.events ?? []).filter((e) => e.event === 'timer')
    expect(
      timer.map((e) => [e.event_type, (new Date(e.timestamp!).getTime() - start) / 1000]),
    ).toEqual([
      ['start', 0],
      ['stop_all', 9],
      ['start', 609],
      ['stop_all', 619],
    ])
  })

  it('rejects a Ride with no samples with a clear error', () => {
    expect(() => buildRideFit(start, [])).toThrow('no samples')
  })
})
