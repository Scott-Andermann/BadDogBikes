const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

// Runs the real script in a throwaway project whose npm scripts stand in for the slow checks.
// A git hook sets GIT_DIR, which would point these commands at the real repo.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
)
const names = ['typecheck', 'lint', 'format:check', 'test', 'race:sweep']

let repo

const git = (...args) => execFileSync('git', args, { cwd: repo, env })
const project = (failing = []) => {
  const scripts = names.map((name) => [
    name,
    failing.includes(name)
      ? `node -e "console.error('broke ${name}'); process.exit(1)" --`
      : 'node -e 0 --', // the -- lets it take the flags check.js adds
  ])
  fs.writeFileSync(
    path.join(repo, 'package.json'),
    JSON.stringify({ scripts: Object.fromEntries(scripts) }),
  )
}
const check = () =>
  spawnSync(process.execPath, ['tooling/check.js'], { cwd: repo, env, encoding: 'utf8' })

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'))
  fs.mkdirSync(path.join(repo, 'tooling'))
  for (const name of ['check.js', 'pr-evidence.js']) {
    fs.copyFileSync(path.join(__dirname, name), path.join(repo, 'tooling', name))
  }
})

afterEach(() => fs.rmSync(repo, { recursive: true, force: true }))

test('passes when every check passes', () => {
  project()
  expect(check().status).toBe(0)
})

test.each(names)(
  'fails and shows why when %s fails',
  (name) => {
    project([name])
    const result = check()
    expect(result.status).toBe(1)
    expect(result.stdout).toContain(`broke ${name}`)
    // The one test script is run once per time zone.
    expect(result.stdout.match(/^FAIL /gm)).toHaveLength(name === 'test' ? 2 : 1)
  },
  30_000,
)

test('runs every test where the clocks change, and the date folders again in UTC', () => {
  project()
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json')))
  pkg.scripts.test = 'node zone.js'
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify(pkg))
  // Records each run's offsets from UTC in January and July, and the folders it was given.
  fs.writeFileSync(
    path.join(repo, 'zone.js'),
    `const offsets = [0, 6].map((month) => new Date(2026, month, 1).getTimezoneOffset())
    const folders = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
    require('fs').appendFileSync('runs', JSON.stringify({ offsets, folders }) + '\\n')`,
  )

  // A developer's own zone makes no difference.
  spawnSync(process.execPath, ['tooling/check.js'], {
    cwd: repo,
    env: { ...env, TZ: 'Asia/Tokyo' },
  })

  const runs = fs.readFileSync(path.join(repo, 'runs'), 'utf8').trim().split('\n').map(JSON.parse)
  expect(runs).toHaveLength(2)
  expect(runs).toContainEqual({ offsets: [300, 240], folders: [] }) // New York
  expect(runs).toContainEqual({ offsets: [0, 0], folders: ['src/app/', 'src/progression/'] })
}, 30_000)

/** Gives the project an origin/master, so the screenshot check runs. */
const track = () => {
  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  git('add', '-A')
  git('-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Start')
  git('update-ref', 'refs/remotes/origin/master', 'HEAD')
}

test('fails and names the signal when a check is killed', () => {
  project()
  fs.writeFileSync(
    path.join(repo, 'tooling/pr-evidence.js'),
    "process.kill(process.pid, 'SIGKILL'); setInterval(() => {}, 1000)",
  )
  track()
  const result = check()
  expect(result.status).toBe(1)
  expect(result.stdout).toContain('SIGKILL')
}, 30_000)

test('checks PR screenshots against origin/master', () => {
  project()
  track()
  fs.mkdirSync(path.join(repo, '.github/pr-evidence'), { recursive: true })
  fs.writeFileSync(path.join(repo, '.github/pr-evidence/shot.png'), 'png')
  git('add', '-A')
  git('-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Screenshot')

  const result = check()

  expect(result.status).toBe(1)
  expect(result.stdout).toContain('shot.png')
}, 30_000)
