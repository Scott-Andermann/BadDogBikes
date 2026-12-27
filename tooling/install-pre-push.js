// Copies tooling/pre-push into the clone's hooks folder, which all its worktrees share. It runs at
// npm ci (the "prepare" script), so it never fails the install.
// Not core.hooksPath on a committed folder: git would then run any hook a checked-out branch adds.
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const source = path.join(__dirname, 'pre-push')
const marker = '# bad-dog-bikes pre-push hook.'
// An inherited GIT_DIR would name another repo.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !['GIT_DIR', 'GIT_WORK_TREE'].includes(name)),
)
const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' }).trim()

function install() {
  // A copy with no .git may sit inside another repo, which git would find.
  if (!fs.existsSync(path.join(root, '.git'))) return
  // Exit 1 is "not set". The user's own setting wins: git would not run a hook installed here.
  const hooksPath = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: root, env })
  if (hooksPath.status !== 1) return

  const hook = path.resolve(root, git('rev-parse', '--git-common-dir'), 'hooks', 'pre-push')
  const present = fs.lstatSync(hook, { throwIfNoEntry: false })
  if (present && !(present.isFile() && fs.readFileSync(hook, 'utf8').includes(marker))) {
    console.log(`Left your own pre-push hook in place: ${hook}`)
    return
  }
  fs.mkdirSync(path.dirname(hook), { recursive: true })
  fs.copyFileSync(source, hook)
  fs.chmodSync(hook, 0o755)
}

try {
  install()
} catch (error) {
  console.log(`pre-push hook not installed: ${error.message}`)
}
