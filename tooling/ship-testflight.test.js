const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

// Runs the real script in a throwaway repo, with npm and npx faked so nothing is built or published.
let root, repo, home, log, record

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const commit = (message) => {
  git('commit', '-q', '--allow-empty', '-m', message)
  git('push', '-q', 'origin', 'HEAD:master')
  return git('rev-parse', 'HEAD')
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-'))
  repo = path.join(root, 'repo')
  home = path.join(root, 'home')
  log = path.join(root, 'npm.log')
  record = path.join(home, '.appstoreconnect', 'baddogbikes-shipped')
  const bin = path.join(root, 'bin')
  for (const dir of [path.join(repo, 'scripts'), path.dirname(record), bin]) {
    fs.mkdirSync(dir, { recursive: true })
  }
  for (const name of ['ship-testflight.sh', 'shipped.sh']) {
    fs.copyFileSync(path.join(__dirname, '..', 'scripts', name), path.join(repo, 'scripts', name))
  }
  const stub = (name, body) =>
    fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  stub('npm', `echo "$*" >>"${log}"\n[ "$2" != "$FAIL_SCRIPT" ]`)
  stub('npx', 'echo "{\\"runtimeVersion\\":\\"$FAKE_RUNTIME\\"}"')

  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  const origin = path.join(root, 'origin.git')
  execFileSync('git', ['init', '-q', '--bare', origin])
  git('remote', 'add', 'origin', origin)
  git('add', '.')
  git('commit', '-q', '-m', 'Start')
  git('push', '-q', 'origin', 'HEAD:master')
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function ship(runtime, args = [], env = {}) {
  const result = spawnSync('bash', ['scripts/ship-testflight.sh', ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: home,
      PATH: `${path.join(root, 'bin')}:${process.env.PATH}`,
      FAKE_RUNTIME: runtime,
      ...env,
    },
  })
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''
  return { status: result.status, calls }
}

const shipped = (runtime, sha) => fs.writeFileSync(record, `runtime=${runtime}\ncommit=${sha}\n`)

test('a JavaScript change publishes an update and is remembered', () => {
  shipped('abc', git('rev-parse', 'HEAD'))
  const head = commit('Fix the lap counter')

  const { status, calls } = ship('abc')

  expect(status).toBe(0)
  expect(calls).toContain('run testflight:update -- --message Fix the lap counter')
  expect(calls).not.toMatch(/^run testflight$/m)
  expect(fs.readFileSync(record, 'utf8')).toBe(`runtime=abc\ncommit=${head}\n`)
})

test.each([
  ['the native code changed', () => shipped('old', git('rev-parse', 'HEAD'))],
  ['nothing has been recorded', () => {}],
])('builds when %s', (_, arrange) => {
  arrange()

  const { status, calls } = ship('abc')

  expect(status).toBe(0)
  expect(calls).toMatch(/^run testflight$/m)
  expect(calls).not.toContain('testflight:update')
})

test('ships nothing when the latest commit is already on TestFlight', () => {
  shipped('abc', git('rev-parse', 'HEAD'))

  const { status, calls } = ship('abc')

  expect(status).toBe(0)
  expect(calls).not.toContain('run testflight')
})

test('a failed update is not remembered as shipped', () => {
  const before = git('rev-parse', 'HEAD')
  shipped('abc', before)
  commit('Fix the lap counter')

  const { status } = ship('abc', [], { FAIL_SCRIPT: 'testflight:update' })

  expect(status).not.toBe(0)
  expect(fs.readFileSync(record, 'utf8')).toBe(`runtime=abc\ncommit=${before}\n`)
})

test.each([
  ['uncommitted changes', () => fs.writeFileSync(path.join(repo, 'draft.ts'), '')],
  ['a commit that is not on master', () => git('commit', '-q', '--allow-empty', '-m', 'Draft')],
])('refuses to ship %s', (_, arrange) => {
  arrange()

  const { status, calls } = ship('abc')

  expect(status).not.toBe(0)
  expect(calls).not.toContain('run testflight')
})

test('a dry run publishes nothing', () => {
  const { status, calls } = ship('abc', ['--dry-run'])

  expect(status).toBe(0)
  expect(calls).not.toContain('run testflight')
})
