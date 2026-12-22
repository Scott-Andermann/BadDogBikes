import { leaderboard } from './raceDisplay'

const order = Array.from({ length: 10 }, (_, i) => ({ id: `rider-${i + 1}` }))
const places = (id: string, field = order) => leaderboard(field, id).map((x) => x.place)

describe('leaderboard', () => {
  it('shows everyone in a field of four', () => {
    expect(places('rider-4', order.slice(0, 4))).toEqual([1, 2, 3, 4])
  })

  it('keeps the leader, the rider and those nearest in a field of ten', () => {
    expect(places('rider-1')).toEqual([1, 2, 3, 4, 5])
    expect(places('rider-3')).toEqual([1, 2, 3, 4, 5])
    expect(places('rider-7')).toEqual([1, 5, 6, 7, 8])
    expect(places('rider-10')).toEqual([1, 7, 8, 9, 10])
  })

  it('pairs each place with its own rider', () => {
    expect(leaderboard(order, 'rider-7').map((x) => x.racer.id)).toEqual([
      'rider-1',
      'rider-5',
      'rider-6',
      'rider-7',
      'rider-8',
    ])
  })
})
