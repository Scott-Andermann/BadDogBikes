// Fails when a change adds or edits a file in .github/pr-evidence that isn't a small JPEG or WebP,
// because every clone keeps every version. Usage: node tooling/pr-evidence.js [base]
const { execFileSync } = require('node:child_process')

const folder = '.github/pr-evidence'
const limit = 100_000
const base = process.argv[2] ?? 'origin/master'
// No shell: file names come from the pull request.
const git = (...args) => execFileSync('git', args)

/** Whether the content is what the name says it is. */
function isImage(name, bytes) {
  if (/\.jpe?g$/i.test(name)) return bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
  const at = (start) => bytes.toString('latin1', start, start + 4)
  return /\.webp$/i.test(name) && at(0) === 'RIFF' && at(8) === 'WEBP'
}

const range = `${base}...HEAD`
const changed = git(
  'diff',
  '--name-only',
  '-z',
  '--no-renames',
  '--diff-filter=d',
  range,
  '--',
  folder,
)
  .toString()
  .split('\0')
  .filter((name) => name && name !== `${folder}/README.md`)

const rejected = changed.filter((name) => {
  const size = Number(git('cat-file', '-s', `HEAD:${name}`))
  return size >= limit || !isImage(name, git('cat-file', 'blob', `HEAD:${name}`))
})

if (rejected.length) {
  // Quoted, so a name can't start a line that GitHub reads as a workflow command.
  for (const name of rejected) console.error(`Not allowed: ${JSON.stringify(name)}`)
  console.error(`Use a JPEG or WebP under 100 KB. See ${folder}/README.md`)
  process.exitCode = 1
}
