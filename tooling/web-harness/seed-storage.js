// Puts the sample Rides into a page's localStorage. The harness also sends this function to the page, so it must not use
// anything from outside itself. Returns 'seeded', 'kept' (already seeded, so what was ridden since stays) or 'refused'.
function seedStorage(storage, seed) {
  const marker = 'badDogBikes.harness'
  const found = storage.getItem(marker)
  // Without the marker, anything stored is someone's own progress, and seeding would wipe it.
  if (found === null && storage.length > 0) return 'refused'
  if (found === seed.version) return 'kept'
  storage.clear()
  for (const [key, value] of Object.entries(seed.storage)) storage.setItem(key, value)
  storage.setItem(marker, seed.version)
  return 'seeded'
}
seedStorage.marker = 'badDogBikes.harness'

module.exports = seedStorage
