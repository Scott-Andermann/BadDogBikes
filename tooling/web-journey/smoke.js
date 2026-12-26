// Proves the driver still matches the app: npm run web:smoke [export folder]
const { openGame, savedProfile, startRace, screenshot, tripleSpeed } = require('./driver')

async function main() {
  const game = await openGame({ dist: process.argv[2] })
  try {
    await tripleSpeed(game.page)
    const profile = await savedProfile(game.page)
    if (!profile) throw new Error('No saved profile')
    await startRace(game.page)
    console.log(await screenshot(game.page, 'smoke-race'))
    if (game.errors.length > 0) throw new Error(`Page errors: ${game.errors.join('; ')}`)
    console.log('PASS')
  } finally {
    await game.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
