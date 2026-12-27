const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

// Installs the hook in a throwaway repo and pushes to a bare remote beside it. Nothing here may
// reach the real repo, so git ignores the GIT_* variables and the user's own config.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: '1',
}

let root, repo

const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
const push = (cwd, ...args) =>
  spawnSync('git', ['push', 'origin', ...args], { cwd, env, encoding: 'utf8' })
const install = (cwd = repo) =>
  spawnSync(process.execPath, ['tooling/install-pre-push.js'], { cwd, env, encoding: 'utf8' })
const hook = () => path.join(repo, '.git', 'hooks', 'pre-push')
const commit = (cwd, message) => {
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-q', '--allow-empty', '-m', message)
}
/** Gives the checkout a check script that runs `code`, or none. */
const script = (cwd, code) =>
  fs.writeFileSync(
    path.join(cwd, 'package.json'),
    JSON.stringify({ scripts: code === undefined ? {} : { check: `node -e "${code}"` } }),
  )
const remoteRefs = () =>
  git(path.join(root, 'origin.git'), 'for-each-ref', '--format=%(refname)').split('\n')

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-'))
  repo = path.join(root, 'repo')
  fs.mkdirSync(path.join(repo, 'tooling'), { recursive: true })
  for (const name of ['install-pre-push.js', 'pre-push']) {
    fs.copyFileSync(path.join(__dirname, name), path.join(repo, 'tooling', name))
  }
  git(root, 'init', '-q', '--bare', 'origin.git')
  git(repo, 'init', '-q')
  git(repo, 'config', 'user.email', 'test@example.com')
  git(repo, 'config', 'user.name', 'Test')
  git(repo, 'config', 'commit.gpgsign', 'false')
  git(repo, 'remote', 'add', 'origin', path.join(root, 'origin.git'))
  script(repo, 'process.exit(1)')
  commit(repo, 'Start')
  git(repo, 'branch', '-M', 'work')
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

test('stops a push when the check fails, and lets it through when it passes', () => {
  expect(install().status).toBe(0)

  expect(push(repo, 'work').status).not.toBe(0)
  expect(remoteRefs()).not.toContain('refs/heads/work')

  script(repo, 'process.exit(0)')
  expect(push(repo, 'work').status).toBe(0)
  expect(remoteRefs()).toContain('refs/heads/work')
})

test('lets a tag and a branch deletion through without checking', () => {
  git(repo, 'push', '-q', 'origin', 'work:old')
  git(repo, 'tag', 'testflight/build-1')
  install()

  for (const ref of ['testflight/build-1', ':old']) {
    const result = push(repo, ref)
    expect(result.status).toBe(0)
    expect(result.stderr).not.toContain('not checked')
  }
  expect(remoteRefs()).toEqual(['refs/tags/testflight/build-1'])
})

test('lets a branch through when its checkout has no check script', () => {
  install()
  script(repo, undefined)
  commit(repo, 'Before the check script')

  expect(push(repo, 'work').status).toBe(0)
})

test('lets a branch through unchecked, and says so, when it is not the one checked out', () => {
  git(repo, 'branch', 'other')
  commit(repo, 'Only here')
  install()

  const result = push(repo, 'other')

  expect(result.status).toBe(0)
  expect(result.stderr).toContain('not checked')
})

test('a push from a linked worktree leaves the config, refs and index alone', () => {
  const linked = path.join(root, 'linked')
  // What the real tests do: run git in a folder of their own, which GIT_DIR would override.
  script(
    repo,
    `const d = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'inner-'));
     const git = (...a) => require('child_process').execFileSync('git', a, { cwd: d });
     git('init', '-q'); git('config', 'user.name', 'Intruder');
     require('fs').writeFileSync(require('path').join(d, 'x'), ''); git('add', 'x');
     require('fs').rmSync(d, { recursive: true })`
      .replace(/\n\s*/g, ' ')
      .replace(/"/g, '\\"'),
  )
  commit(repo, 'A check that uses git')
  git(repo, 'worktree', 'add', '-q', '-b', 'side', linked)
  install(linked)
  const state = () => [
    git(repo, 'config', '--local', '--list'),
    git(repo, 'for-each-ref', 'refs/heads'),
    git(linked, 'status', '--porcelain'),
    git(linked, 'ls-files', '--stage'),
  ]
  const before = state()

  expect(push(linked, 'side').status).toBe(0)
  expect(state()).toEqual(before)
})

test('leaves a pre-push it did not write', () => {
  fs.writeFileSync(hook(), '#!/bin/sh\nexit 0\n')

  expect(install().status).toBe(0)

  expect(fs.readFileSync(hook(), 'utf8')).toBe('#!/bin/sh\nexit 0\n')
})

test('updates its own pre-push', () => {
  install()
  fs.appendFileSync(path.join(repo, 'tooling', 'pre-push'), '# newer\n')

  install()

  expect(fs.readFileSync(hook(), 'utf8')).toContain('# newer')
})

test('does nothing when core.hooksPath is set', () => {
  git(repo, 'config', 'core.hooksPath', 'elsewhere')

  expect(install().status).toBe(0)

  expect(fs.existsSync(hook())).toBe(false)
  expect(fs.existsSync(path.join(repo, 'elsewhere'))).toBe(false)
})

// An EAS build or a downloaded copy, which can sit inside somebody else's repo.
test('does nothing in a folder that is not a checkout', () => {
  const copy = path.join(repo, 'copy')
  fs.cpSync(path.join(repo, 'tooling'), path.join(copy, 'tooling'), { recursive: true })

  expect(install(copy).status).toBe(0)

  expect(fs.existsSync(hook())).toBe(false)
})

test('does not fail the install when git cannot be run', () => {
  const result = spawnSync(process.execPath, ['tooling/install-pre-push.js'], {
    cwd: repo,
    env: { ...env, PATH: '' },
    encoding: 'utf8',
  })

  expect(result.status).toBe(0)
})
