import type { Peaks } from '../core/ride-metrics'
import type { RideEntry } from './rideHistory'
import { rideRecords } from './useRideRecords'

jest.mock('@react-native-async-storage/async-storage', () => ({}))

const dayMs = 24 * 60 * 60 * 1000
const now = new Date(2026, 11, 25)
/** A Ride with a FIT file, on a trainer unless `more` says not. */
const ridden = (daysAgo: number, peaks?: Peaks, more: Partial<RideEntry> = {}) =>
  ({
    version: 1,
    kind: 'ramp',
    id: daysAgo,
    finishedAtMs: now.getTime() - daysAgo * dayMs,
    trainerActiveSeconds: 600,
    fitFile: 'x.fit',
    peaks,
    ...more,
  }) as RideEntry
const peaksOf = (rides: RideEntry[]) => rideRecords(rides, now).peaks

it('gives the best of the last 90 days once three trainer Rides have peaks', () => {
  const rides = [
    ridden(1, { 60: 300 }),
    ridden(80, { 60: 320, 300: 250 }),
    ridden(100, { 60: 400 }),
  ]
  expect(peaksOf(rides)).toEqual({ 60: 320, 300: 250 })
  expect(
    peaksOf([
      ...rides.slice(1),
      ridden(2, { 60: 999 }, { trainerActiveSeconds: null }),
      ridden(3, {}),
    ]),
  ).toEqual({})
})

it('claims nothing while a trainer Ride of the last 90 days still has to be read', () => {
  const rides = [ridden(1, { 60: 300 }), ridden(2, { 60: 310 }), ridden(3, { 60: 320 })]
  expect(peaksOf([...rides, ridden(20)])).toEqual({})
  expect(peaksOf([...rides, ridden(100)])).toEqual({ 60: 320 })
})
