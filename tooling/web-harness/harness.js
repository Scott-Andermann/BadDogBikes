/* global window */
// Serves a web export with the harness in front of the app, and opens it in Chrome for scripts.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { exportWeb, serve, launch, back } = require('../web-journey/driver')
const seedStorage = require('./seed-storage')
const checkAbsent = require('./check-absent')

const root = path.resolve(__dirname, '../..')
// Its own gitignored folder, so an export in dist/ is left alone.
const buildDir = path.join(root, 'build/web-harness')
const exportDir = path.join(buildDir, 'dist')
/** The export with the on-screen pads and Demo controls, apart so the two are never mixed up. */
const padsExportDir = path.join(buildDir, 'pads')
const seedFile = path.join(buildDir, 'seed.json')

const run = (command, args, env) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })

/** Exports what riders get, or with `pads` what a development build can do. Returns the folder. */
function exportHarness({ pads = false } = {}) {
  const dir = pads ? padsExportDir : exportDir
  exportWeb(dir, { pads })
  checkAbsent(dir)
  return dir
}

function makeSeed() {
  fs.mkdirSync(buildDir, { recursive: true })
  run('npx', ['jest', '--config', 'tooling/web-harness/jest.config.js'], { HARNESS_SEED: seedFile })
}

/** Serves `dist` on 127.0.0.1. `seed` is the generator's file, or null for an app with no progress. */
function serveHarness({ dist = exportDir, seed = seedFile, port } = {}) {
  const script = (body) => ({ type: 'text/javascript', body })
  const routes = {
    '/__harness/page.js': script(
      `${seedStorage}\nseedStorage.marker = '${seedStorage.marker}'\n` +
        fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8'),
    ),
  }
  if (seed)
    routes['/__harness/seed.js'] = script(`window.__harnessSeed = ${fs.readFileSync(seed, 'utf8')}`)
  // The version in each URL stops a browser running an older copy.
  const tags = Object.keys(routes)
    .sort((a, b) => b.localeCompare(a)) // the seed before the page script that reads it
    .map((url) => {
      const version = crypto.createHash('sha1').update(routes[url].body).digest('hex').slice(0, 10)
      return `<script src="${url}?v=${version}"></script>`
    })
    .join('')
  const inject = (html) => {
    if (!html.includes('<head>')) throw new Error('index.html has no <head> to add the harness to.')
    return html.replace('<head>', `<head>${tags}`)
  }
  return serve(dist, { port, routes, index: inject })
}

/** A seeded app on Home in a new temporary Chrome profile. Build first: exportWeb() and makeSeed(). */
async function openHarness({ viewport, ...options } = {}) {
  const server = await serveHarness(options)
  const { browser, page, errors } = await launch(viewport)
  const url = `http://127.0.0.1:${server.address().port}/`
  await page.goto(url)
  const close = async () => {
    await browser.close()
    server.close()
  }

  const button = (name) => page.getByRole('button', { name })
  /** From Home, connects the fake trainer and, unless `strap` is false, the fake strap, then returns Home. */
  async function pair({ strap = true } = {}) {
    await button(/^Settings/).click()
    await button('Scan for trainers').click()
    await button('Disconnect trainer').waitFor()
    if (strap) {
      await button('Scan for heart rate straps').click()
      await button('Disconnect heart rate strap').waitFor()
    }
    await back(page)
  }
  const setSpeed = (speed) => page.evaluate((next) => window.harness.setSpeed(next), speed)

  return { page, errors, url, pair, setSpeed, close }
}

module.exports = {
  exportWeb: exportHarness,
  makeSeed,
  serveHarness,
  openHarness,
  exportDir,
  padsExportDir,
  seedFile,
}
