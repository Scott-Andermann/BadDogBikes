import { bestLapOf } from './bestLap'

const ride = { lapTimes: [60, 50, 55], lapMeters: 1000, solo: true, road: 'flat-1000' }

describe('the best lap', () => {
  it('says where on the Ride clock and course the fastest lap began', () => {
    expect(bestLapOf(ride)).toEqual({
      seconds: 50,
      startSeconds: 60,
      startMeters: 1000,
      lapMeters: 1000,
      solo: true,
      road: 'flat-1000',
    })
  })

  it('begins after a Time Trial run-up, which is not one of the laps', () => {
    expect(bestLapOf({ ...ride, runUp: { seconds: 20, meters: 1000 } })).toMatchObject({
      startSeconds: 80,
      startMeters: 2000,
    })
  })

  it('is null without a finished lap', () => {
    expect(bestLapOf({ ...ride, lapTimes: [] })).toBeNull()
  })
})
