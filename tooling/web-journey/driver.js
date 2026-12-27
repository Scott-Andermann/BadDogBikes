// Drives the exported web app in Chrome for browser journeys. See .claude/skills/verify-project.
const fs = require('fs')
const http = require('http')
const path = require('path')
const { execFileSync } = require('child_process')
const { chromium } = require('playwright-core')

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
}
const encodings = { '.br': 'br', '.gz': 'gzip' }

const root = path.resolve(__dirname, '../..')
// Its own gitignored folder: an export with the pads never goes to dist/.
const padsDir = path.join(root, 'build/web-pads')

/**
 * Exports the web app to `dir`, with the on-screen pads and Demo controls only when `pads` is true. The flag is set
 * either way, so one in the shell or a .env file can't leak in, and Metro's cache is cleared, which keeps the value.
 */
function exportWeb(dir, { pads = false } = {}) {
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear', '--output-dir', dir], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_PADS: pads ? '1' : '0' },
  })
}

// `routes` answers extra paths, and `index` rewrites index.html; the web harness uses both.
function serve(dist, { port = 0, routes = {}, index } = {}) {
  const root = path.resolve(dist)
  if (!fs.existsSync(path.join(root, 'index.html')))
    throw new Error(`No index.html in ${root}. Run: npx expo export --platform web`)
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0]
    if (Object.hasOwn(routes, url)) {
      res.setHeader('Content-Type', routes[url].type)
      res.setHeader('Cache-Control', 'no-store')
      return res.end(routes[url].body)
    }
    let name
    try {
      name = decodeURIComponent(url)
    } catch {
      res.statusCode = 400
      return res.end()
    }
    const file = path.join(root, path.normalize(name))
    const found =
      file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile()
        ? file
        : path.join(root, 'index.html')
    if (index && found === path.join(root, 'index.html')) {
      res.setHeader('Content-Type', 'text/html')
      res.setHeader('Cache-Control', 'no-store')
      return res.end(index(fs.readFileSync(found, 'utf8')))
    }
    const encoding = encodings[path.extname(found)]
    const type = types[path.extname(encoding ? found.slice(0, -3) : found)]
    if (type) res.setHeader('Content-Type', type)
    if (encoding) res.setHeader('Content-Encoding', encoding)
    fs.createReadStream(found).pipe(res)
  })
  return new Promise((ready, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => ready(server))
  })
}

// Chrome with a new temporary profile.
async function launch(viewport = { width: 1440, height: 900 }) {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  return { browser, page, errors }
}

// A new temporary profile, past the FTP screen, on Home. `dist` may be any export, such as the base branch's.
async function openGame({ dist = 'dist', viewport, ftp = 200 } = {}) {
  const server = await serve(dist)
  const { browser, page, errors } = await launch(viewport)
  await page.goto(`http://localhost:${server.address().port}/`)
  await page.getByLabel('FTP in W').fill(String(ftp))
  await page.getByRole('button', { name: 'Save and look around' }).click()
  const close = async () => {
    await browser.close()
    server.close()
  }
  return { page, errors, close }
}

// Exact, because other buttons have "Back" in their names.
const back = (page) => page.getByRole('button', { name: 'Back', exact: true }).click()

// Switches do not report aria-checked on web, so read settings from here.
const savedProfile = (page) =>
  page.evaluate("JSON.parse(localStorage.getItem('badDogBikes.profile.v1'))")

const text = async (page) => (await page.innerText('body')).replace(/\n+/g, ' | ')

// From Home, run Races at three times speed.
async function tripleSpeed(page) {
  await page.getByRole('button', { name: /^Settings/ }).click()
  await page.getByText('Demo controls').click()
  await page.getByRole('switch', { name: 'Race at ×3 speed' }).click()
  await back(page)
}

// From Home to a Race at GO, on the pads, which only an export made with them has: headless Chrome offers Web Bluetooth, so a connect screen comes first.
async function startRace(page) {
  await page.getByRole('button', { name: /^Ride/ }).click()
  await page.getByText('Race', { exact: true }).first().click()
  await page.getByRole('button', { name: /^Race, / }).click()
  await page.getByRole('button', { name: 'Use on-screen pads' }).click()
  await page.getByRole('button', { name: 'Skip to the start' }).click()
  // The countdown can take far longer than its length in headless Chrome.
  await page.getByText('GO!', { exact: true }).waitFor({ timeout: 60000 })
}

// Saved where verify-project keeps evidence.
async function screenshot(page, name) {
  const file = path.join('evidence', 'screenshots', `${name}-web.png`)
  await page.screenshot({ path: file })
  return file
}

// npm run web:pads
if (require.main === module) exportWeb(padsDir, { pads: true })

module.exports = {
  exportWeb,
  padsDir,
  serve,
  launch,
  openGame,
  back,
  savedProfile,
  text,
  tripleSpeed,
  startRace,
  screenshot,
}
