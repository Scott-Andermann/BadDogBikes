/* global navigator, window */
// Fails if a web export lets anyone ride without a trainer: node tooling/web-journey/check-pads.js [export folder]
// It drives the export rather than searching it, as the pads' wording is bundled even where they are switched off.
// Every Ride type must ask for a trainer, then start on the same screen once the harness's fake one is connected.
// In a browser without Web Bluetooth it must ask too, and never mention the pads.
const { openHarness } = require('../web-harness/harness')
const { back, launch, serve } = require('./driver')

const button = (page, name) => page.getByRole('button', { name })
const chooseRide = async (page, mode) => {
  await button(page, /^Ride/).click()
  await page.getByText(mode, { exact: true }).first().click()
}
const training = (type) => async (page) => {
  await chooseRide(page, 'Training Ride')
  await page.getByRole('radio', { name: new RegExp(`${type} · Depth`) }).click()
  await expectNoPads(page, 'Ride setup')
  await button(page, 'Start Ride').click()
}
const route = (timeTrial) => async (page) => {
  await chooseRide(page, 'Route Ride')
  await page.getByRole('radio', { name: /Barricade/ }).click()
  if (timeTrial) await page.getByRole('switch', { name: 'Time Trial' }).click()
  await button(page, 'Start Ride').click()
}

// `reach` goes from Home to where the Ride would start; `start` is the button that starts it once a trainer is there.
const rides = [
  ...['Threshold', 'Endurance', 'VO2 Max'].map((type) => ({
    name: `${type} Training Ride`,
    reach: training(type),
    start: 'Start Ride',
  })),
  { name: 'Route Ride', reach: route(false), start: 'Start Ride' },
  { name: 'Time Trial', reach: route(true), start: 'Start Ride' },
  {
    name: 'Race',
    start: 'Start Race',
    reach: async (page) => {
      await chooseRide(page, 'Race')
      await button(page, /^Race, /).click()
    },
    started: (page) => button(page, 'Skip to the start').click(),
  },
  {
    name: 'Ramp Test',
    start: 'Start Ramp Test',
    reach: (page) => chooseRide(page, 'FTP Test'),
  },
  {
    name: 'Ramp Test on first launch',
    start: 'Start Ramp Test',
    firstLaunch: true,
    reach: (page) => button(page, 'Save and take the Ramp Test').click(),
  },
]

const expect = (ok, message) => {
  if (!ok) throw new Error(message)
}

/** The pads by name, or their buttons and keys. */
const mentionsPads = /on-screen pads|PEDAL|PUSH|\bSpace\b/

async function expectNoPads(page, where) {
  const found = (await page.innerText('body')).match(mentionsPads)
  expect(!found, `${where} mentions the pads: "${found?.[0]}"`)
}

/** Past the first launch screen, unless the walk starts there. */
async function enter(page, ride) {
  await page.getByLabel('FTP in W').fill('200')
  if (!ride.firstLaunch) await button(page, 'Save and look around').click()
}

/** The screen that asks for a trainer, with no way to ride without one. */
async function expectPairing(page) {
  const asked = page.getByText('Connect trainer', { exact: true })
  const riding = button(page, /^Pause|^Hold to pedal/)
  await asked.or(riding).first().waitFor()
  expect(await asked.isVisible(), 'the Ride started without a trainer')
  await expectNoPads(page, 'the connect screen')
  const text = await page.innerText('body')
  expect(text.includes('You need a smart trainer to ride.'), 'nothing says a trainer is needed')
  return text
}

async function expectStart(page, ride) {
  await ride.started?.(page)
  await button(page, /^Pause/).waitFor({ timeout: 60000 })
  await expectNoPads(page, 'the Ride')
}

/** A new rider with a browser that has Web Bluetooth and, at first, no trainer connected. */
async function withTrainer(dist, ride) {
  const game = await openHarness({ dist, seed: null })
  const { page } = game
  try {
    await enter(page, ride)
    await ride.reach(page)
    await expectPairing(page)
    await button(page, 'Scan for trainers').click()
    await button(page, 'Disconnect trainer').waitFor()
    await button(page, ride.start).click()
    await expectStart(page, ride)
    expect(game.errors.length === 0, `page errors: ${game.errors.join('; ')}`)
  } finally {
    await game.close()
  }
}

/** The trainer drops after setup, before Start: back to pairing, not on to the Ride. */
async function lostBeforeStart(dist) {
  const game = await openHarness({ dist, seed: null })
  const { page } = game
  try {
    await enter(page, {})
    await game.pair({ strap: false })
    await chooseRide(page, 'Training Ride')
    await button(page, 'Start Ride').waitFor()
    await page.evaluate(() => window.harness.trainer.disconnect())
    await button(page, 'Start Ride').click()
    await expectPairing(page)
  } finally {
    await game.close()
  }
}

/** Without Web Bluetooth: what to do, no pads, no Start button that could never work, and no Demo controls. */
async function withoutBluetooth(url, ride) {
  const { browser, page, errors } = await launch()
  try {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'bluetooth', { value: undefined }),
    )
    await page.goto(url)
    await enter(page, ride)
    if (ride.reach) {
      await ride.reach(page)
      const text = await expectPairing(page)
      expect(text.includes('Use Chrome on a computer.'), 'nothing says what to do')
      expect((await button(page, ride.start).count()) === 0, `"${ride.start}" can never work here`)
      await back(page)
    } else {
      await button(page, /^Settings/).click()
      await button(page, 'Change FTP').waitFor()
      await expectNoPads(page, 'Settings')
      expect((await page.getByText('Demo controls').count()) === 0, 'Settings has Demo controls')
    }
    expect(errors.length === 0, `page errors: ${errors.join('; ')}`)
  } finally {
    await browser.close()
  }
}

async function main() {
  const dist = process.argv[2] ?? 'dist'
  const server = await serve(dist)
  const url = `http://127.0.0.1:${server.address().port}/`
  const checks = [
    ...rides.map((ride) => [`${ride.name}, then connect`, () => withTrainer(dist, ride)]),
    ['Trainer lost before Start', () => lostBeforeStart(dist)],
    ...rides.map((ride) => [`${ride.name}, no Web Bluetooth`, () => withoutBluetooth(url, ride)]),
    ['Settings, no Web Bluetooth', () => withoutBluetooth(url, {})],
  ]
  let failed = 0
  try {
    for (const [name, check] of checks) {
      try {
        await check()
        console.log(`ok   ${name}`)
      } catch (error) {
        failed++
        console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`)
      }
    }
  } finally {
    server.close()
  }
  if (failed) throw new Error(`${failed} of ${checks.length} checks failed for ${dist}.`)
  console.log('No way to ride without a trainer.')
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
