// Runs what CI's check job runs, side by side: one line per check, then the output of any that
// failed. Usage: npm run check
const { execFileSync, spawn } = require('node:child_process')
const os = require('node:os')
const path = require('node:path')

// Jest and the race sweep would each take every core, so each gets half.
const workers = Math.max(1, Math.floor(os.availableParallelism() / 2))

// Every test runs where the clocks change, so a week or a day taken to be 24-hour spans fails.
// The folders with date code run again in UTC, which is quick enough for one worker in four.
const tests = (zone, share, ...folders) => [
  `test (${zone})`,
  'npm',
  ['run', 'test', '--', '--ci', `--maxWorkers=${share}`, ...folders],
  { TZ: zone },
]

const checks = [
  ['typecheck', 'npm', ['run', 'typecheck']],
  ['lint', 'npm', ['run', 'lint']],
  ['format:check', 'npm', ['run', 'format:check']],
  tests('America/New_York', workers),
  tests('UTC', Math.max(1, Math.floor(workers / 2)), 'src/app/', 'src/progression/'),
  ['race:sweep', 'npm', ['run', 'race:sweep', '--', '--workers', String(workers)]],
]

// On a pull request CI has no origin/master and runs this in its own step, against the PR's base.
try {
  execFileSync('git', ['rev-parse', '--verify', '--quiet', 'origin/master'], { stdio: 'ignore' })
  checks.push(['pr-evidence', process.execPath, [path.join(__dirname, 'pr-evidence.js')]])
} catch {
  console.log('skip pr-evidence (no origin/master)')
}

function run([name, command, args, env]) {
  const started = Date.now()
  const child = spawn(command, args, {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const output = []
  child.stdout.on('data', (chunk) => output.push(chunk))
  child.stderr.on('data', (chunk) => output.push(chunk))
  child.on('error', (error) => output.push(Buffer.from(`${error.message}\n`)))
  return new Promise((resolve) =>
    child.on('close', (code, signal) => {
      if (signal) output.push(Buffer.from(`Stopped by ${signal}\n`))
      const seconds = Math.round((Date.now() - started) / 1000)
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds} s)`)
      resolve({ name, failed: code !== 0, output: Buffer.concat(output).toString() })
    }),
  )
}

Promise.all(checks.map(run)).then((results) => {
  for (const { name, failed, output } of results) {
    if (!failed) continue
    console.log(`\n--- ${name} ---\n${output}`)
    process.exitCode = 1
  }
})
