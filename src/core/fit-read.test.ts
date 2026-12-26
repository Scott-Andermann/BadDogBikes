import { readRideFit } from './fit-read'
import { buildRideFit } from './ride-fit'

const start = Date.UTC(2026, 11, 18, 8)

describe('readRideFit', () => {
  const sample = (atMs: number, powerWatts: number) => ({
    timestampMs: start + atMs,
    powerWatts,
    cadenceRpm: 90,
  })

  it('reads back what was ridden, in whole seconds, across a pause', () => {
    const samples = [
      { ...sample(0, 150), heartRateBpm: 130 },
      sample(1400, 160),
      { ...sample(2000, 160), distanceOnly: true },
      sample(9000, 170),
    ]
    const { bytes } = buildRideFit(start, samples, [{ startMs: start + 2500, endMs: start + 8000 }])
    expect(readRideFit(bytes)).toEqual({
      samples: [
        { ...sample(0, 150), heartRateBpm: 130 },
        sample(1000, 160),
        { ...sample(2000, 0), cadenceRpm: 0, distanceOnly: true },
        sample(9000, 170),
      ],
      pauses: [{ startMs: start + 2000, endMs: start + 8000 }],
    })
  })

  // Written by the encoder of 2026-12-18, before records and totals held a distance.
  it('reads a file from before distance was recorded', () => {
    const old =
      'DhAACPUAAAAuRklUyz5AAAAAAAQAAQABAoQCAoQEBIYABP8AAAAAnIdFQQAAFQAD/QSGAAEAAQEAAQCch0UAAEIAABQABP0EhgcChAQBAgMBAgIAnIdFlgBV/wIBnIdFoABWjAECnIdFAARDAAATAAf9BIYAAQABAQACBIYHBIYIBIb+AoQDApyHRQkBAJyHRdAHAADQBwAAAABEAAASAAv9BIYAAQABAQACBIYHBIYIBIb+AoQFAQAGAQAZAoQaAoQEApyHRQgBAJyHRdAHAADQBwAAAAACBgAAAQBFAAAiAAb9BIYABIYBAoQCAQADAQAEAQAFApyHRdAHAAABAAAaAVJ6'
    expect(readRideFit(Uint8Array.from(Buffer.from(old, 'base64')))).toEqual({
      samples: [
        { ...sample(0, 150), cadenceRpm: 85 },
        { ...sample(1000, 160), cadenceRpm: 86, heartRateBpm: 140 },
      ],
      pauses: [],
    })
  })

  it('refuses a file with a changed byte, a shortened file and an empty one', () => {
    const { bytes } = buildRideFit(start, [sample(0, 150), sample(1000, 160)])
    for (let i = 0; i < bytes.length; i++) {
      const changed = bytes.slice()
      changed[i]! ^= 1
      expect(readRideFit(changed)).toBeNull()
    }
    for (let length = 0; length < bytes.length; length++)
      expect(readRideFit(bytes.subarray(0, length))).toBeNull()
  })
})
