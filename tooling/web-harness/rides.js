/* global window */
// npm run web:harness:rides: finishes a Race, a Route Ride, a Training Ride and a Ramp Test in Chrome with the fake
// trainer and strap, and fails unless each one is saved. `-- --skip-export` reuses the last export.
const { exportWeb, makeSeed, openHarness } = require('./harness')

/** The app's time goes this many times as fast while a Ride runs. */
const speed = 60

const rides = {
  race: async (page) => {
    await page.getByText('Race', { exact: true }).first().click()
    await page.getByRole('button', { name: /^Race, / }).click()
    await page.getByRole('button', { name: 'Skip to the start' }).click()
  },
  route: async (page) => {
    await page.getByText('Route Ride', { exact: true }).click()
    // No Speed Traps, so a rider who never eases off gets round.
    await page.getByRole('radio', { name: /Barricade/ }).click()
    await page.getByRole('button', { name: 'Start Ride' }).click()
  },
  training: async (page) => {
    await page.getByText('Training Ride', { exact: true }).click()
    await page.getByRole('button', { name: 'Start Ride' }).click()
  },
  ramp: async (page) => {
    await page.getByText('FTP Test', { exact: true }).click()
    await page.evaluate(() => (window.harness.trainer.maxWatts = 310))
  },
}

async function finish(kind) {
  // A new browser for each, so each starts from the same sample Rides.
  const game = await openHarness()
  const { page } = game
  try {
    await game.pair()
    const before = await page.evaluate(() => window.harness.rides().length)
    await page.getByRole('button', { name: /^Ride/ }).click()
    await rides[kind](page)
    await game.setSpeed(speed)
    await page.getByRole('button', { name: /^Pause/ }).waitFor()
    const started = Date.now()
    await page.waitForFunction((count) => window.harness.rides().length > count, before, {
      timeout: 600000,
      polling: 500,
    })
    const ride = await page.evaluate(() => window.harness.rides()[0])
    const done = {
      race: ride.finished === true,
      route: ride.finishSeconds > 0,
      training: ride.forfeited === false,
      ramp: ride.ftp > 0,
    }[kind]
    if (ride.kind !== kind || !done || !ride.hasHeartRate || !ride.fitFile)
      throw new Error(
        `Not finished with trainer and strap: ${JSON.stringify(ride.summary?.report)}`,
      )
    if (game.errors.length) throw new Error(`Page errors: ${game.errors.join('; ')}`)
    const seconds = Math.round((Date.now() - started) / 1000)
    console.log(`PASS ${kind}: ${ride.minutesRidden.toFixed(1)} min ridden in ${seconds} s`)
  } catch (error) {
    await page.screenshot({ path: `build/web-harness/failed-${kind}.png` })
    throw new Error(`${kind}: ${error.message}`)
  } finally {
    await game.close()
  }
}

async function main() {
  if (!process.argv.includes('--skip-export')) exportWeb()
  makeSeed()
  for (const kind of Object.keys(rides)) await finish(kind)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
