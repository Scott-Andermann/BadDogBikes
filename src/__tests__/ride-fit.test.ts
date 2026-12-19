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

  it('rejects a Ride with no samples with a clear error', () => {
    expect(() => buildRideFit(start, [])).toThrow('no samples')
  })
})
