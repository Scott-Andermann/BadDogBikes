const seedStorage = require('./seed-storage')

const storageWith = (entries) => {
  const kept = new Map(Object.entries(entries))
  return {
    get length() {
      return kept.size
    },
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    clear: () => kept.clear(),
    all: () => Object.fromEntries(kept),
  }
}
const seed = { version: 'b', storage: { 'badDogBikes.profile.v1': 'sample' } }
const marker = seedStorage.marker

it('leaves data the harness did not create', () => {
  const storage = storageWith({ 'badDogBikes.profile.v1': 'mine' })
  expect(seedStorage(storage, seed)).toBe('refused')
  expect(storage.all()).toEqual({ 'badDogBikes.profile.v1': 'mine' })
})

it('seeds an empty browser', () => {
  const storage = storageWith({})
  expect(seedStorage(storage, seed)).toBe('seeded')
  expect(storage.all()).toEqual({ ...seed.storage, [marker]: 'b' })
})

it('keeps what was ridden on the same seed across a reload', () => {
  const storage = storageWith({ [marker]: 'b', 'badDogBikes.ride.v1.1': 'ridden' })
  expect(seedStorage(storage, seed)).toBe('kept')
  expect(storage.getItem('badDogBikes.ride.v1.1')).toBe('ridden')
})

it('replaces an older seed of its own', () => {
  const storage = storageWith({ [marker]: 'a', 'badDogBikes.ride.v1.1': 'ridden' })
  expect(seedStorage(storage, seed)).toBe('seeded')
  expect(storage.all()).toEqual({ ...seed.storage, [marker]: 'b' })
})
