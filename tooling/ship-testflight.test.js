const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

// Runs the real script in a throwaway repo, with npm and npx faked so nothing is built or published.
let root, repo, origin, log

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const commit = (message) => {
  git('commit', '-q', '--allow-empty', '-m', message)
  git('push', '-q', 'origin', 'HEAD:master')
  return git('rev-parse', 'HEAD')
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-'))
  repo = path.join(root, 'repo')
  log = path.join(root, 'npm.log')
  const bin = path.join(root, 'bin')
  for (const dir of [path.join(repo, 'scripts'), bin]) {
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
  origin = path.join(root, 'origin.git')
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
      PATH: `${path.join(root, 'bin')}:${process.env.PATH}`,
      FAKE_RUNTIME: runtime,
      ...env,
    },
  })
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''
  return { status: result.status, calls }
}

// A ship recorded from another checkout: the tag is on origin only.
function shipped(runtime, sha, name = 'build-1', date = '2026-01-01T00:00:00Z') {
  execFileSync('git', ['tag', '-a', `testflight/${name}`, '-m', `runtime=${runtime}`, sha], {
    cwd: repo,
    env: { ...process.env, GIT_COMMITTER_DATE: date },
  })
  git('push', '-q', 'origin', `testflight/${name}`)
  git('tag', '-d', `testflight/${name}`)
}

// What origin has recorded, as "name runtime commit".
const records = () =>
  execFileSync(
    'git',
    [
      'for-each-ref',
      '--format=%(refname:short) %(contents:subject) %(*objectname)',
      'refs/tags/testflight',
    ],
    { cwd: origin, encoding: 'utf8' },
  )
    .trim()
    .split('\n')

test('a JavaScript change publishes an update and is remembered', () => {
  shipped('abc', git('rev-parse', 'HEAD'))
  const head = commit('Fix the lap counter')

  const { status, calls } = ship('abc')

  expect(status).toBe(0)
  expect(calls).toContain('run testflight:update -- --message Fix the lap counter')
  expect(calls).not.toMatch(/^run testflight$/m)
  expect(records()).toContainEqual(
    expect.stringMatching(new RegExp(`^testflight/update-[\\d-]+ runtime=abc ${head}$`)),
  )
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
  shipped('abc', git('rev-parse', 'HEAD'))
  commit('Fix the lap counter')

  const { status } = ship('abc', [], { FAIL_SCRIPT: 'testflight:update' })

  expect(status).not.toBe(0)
  expect(records()).toHaveLength(1)
})

test('a build recorded with a note still matches its runtime version', () => {
  execFileSync(
    'bash',
    ['-c', 'source scripts/shipped.sh; record_shipped build-6 abc HEAD "Uncommitted changes."'],
    { cwd: repo },
  )
  commit('Fix the lap counter')

  const { calls } = ship('abc')

  expect(calls).toContain('run testflight:update')
})

test('compares against the newest record, not the first by name', () => {
  shipped('old', git('rev-parse', 'HEAD'), 'update-20260101-000000', '2026-01-01T00:00:00Z')
  shipped('abc', git('rev-parse', 'HEAD'), 'build-2', '2026-02-01T00:00:00Z')
  commit('Fix the lap counter')

  const { calls } = ship('abc')

  expect(calls).toContain('run testflight:update')
})

test('an update still succeeds when its tag cannot be pushed', () => {
  shipped('abc', git('rev-parse', 'HEAD'))
  commit('Fix the lap counter')
  fs.writeFileSync(path.join(origin, 'hooks', 'pre-receive'), '#!/bin/sh\nexit 1\n', {
    mode: 0o755,
  })

  const { status } = ship('abc')

  expect(status).toBe(0)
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
