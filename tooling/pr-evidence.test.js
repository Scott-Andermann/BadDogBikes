const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const script = path.join(__dirname, 'pr-evidence.js')
// A git hook sets GIT_DIR, which would point these commands at the real repo.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
)
const jpeg = (bytes) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(bytes - 3)])
const webp = Buffer.from('RIFF\0\0\0\0WEBPVP8 ')
const png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')

let repo
const git = (...args) => execFileSync('git', args, { cwd: repo, env })
const commit = (files) => {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(repo, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  git('add', '-A')
  git('-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'change')
}
const check = () =>
  spawnSync(process.execPath, [script, 'base'], { cwd: repo, env, encoding: 'utf8' })
const evidence = (name) => `.github/pr-evidence/${name}`

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'))
  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  commit({ [evidence('old.png')]: Buffer.concat([png, Buffer.alloc(200_000)]) })
  git('branch', 'base')
})

afterEach(() => fs.rmSync(repo, { recursive: true, force: true }))

test('accepts small JPEG and WebP images, the README, and files elsewhere', () => {
  commit({
    [evidence('152/a.jpg')]: jpeg(99_999),
    [evidence('b.JPEG')]: jpeg(10),
    [evidence('c d.webp')]: webp,
    [evidence('README.md')]: 'The limit',
    'assets/big.png': Buffer.alloc(200_000),
  })
  expect(check().status).toBe(0)
})

test.each([
  ['an image at the limit', 'big.jpg', jpeg(100_000)],
  ['a small PNG', 'small.png', png],
  ['a PNG renamed to .jpg', 'renamed.jpg', png],
  ['a PNG renamed to .webp', 'renamed.webp', png],
  ['a video', 'clip.mp4', Buffer.from('mp4')],
  ['a README in a subfolder', '152/README.md', 'notes'],
  ['a file name with a newline', 'a\nb.png', png],
])('rejects %s', (_case, name, content) => {
  commit({ [evidence(name)]: content })
  const result = check()
  expect(result.status).toBe(1)
  expect(result.stderr).toContain(JSON.stringify(evidence(name)))
})

test('rejects an existing image that was modified', () => {
  commit({ [evidence('old.png')]: png })
  expect(check().status).toBe(1)
})

test('rejects an existing image that was renamed', () => {
  git('mv', evidence('old.png'), evidence('new.png'))
  commit({})
  expect(check().stderr).toContain('new.png')
})

test('allows deleting an existing image', () => {
  git('rm', '-q', evidence('old.png'))
  commit({})
  expect(check().status).toBe(0)
})

test('ignores images the base branch added or changed after the change started', () => {
  git('checkout', '-q', 'base')
  commit({ [evidence('theirs.png')]: png, [evidence('old.png')]: png })
  git('checkout', '-q', '-')
  commit({ [evidence('ours.jpg')]: jpeg(10) })
  expect(check().status).toBe(0)
})

test('fails when the base cannot be read', () => {
  git('branch', '-D', 'base')
  expect(check().status).not.toBe(0)
})
