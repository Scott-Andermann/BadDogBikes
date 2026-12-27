// Fails if a web export has any of the harness in it: node tooling/web-harness/check-absent.js [export folder]
const fs = require('fs')
const path = require('path')

// Words only the harness uses.
const traces = ['__harness', 'badDogBikes.harness', 'Test Trainer', 'Test Strap', 'fake-trainer']

function checkAbsent(dist) {
  if (!fs.existsSync(path.join(dist, 'index.html')))
    throw new Error(`No index.html in ${dist}, so there is no export to check.`)
  for (const name of fs.readdirSync(dist, { recursive: true })) {
    const file = path.join(dist, name)
    if (!fs.statSync(file).isFile()) continue
    const bytes = fs.readFileSync(file)
    const trace = traces.find((word) => bytes.includes(word))
    if (trace) throw new Error(`The web harness is in the export: ${name} has "${trace}".`)
  }
}

module.exports = checkAbsent

if (require.main === module) {
  try {
    checkAbsent(process.argv[2] ?? 'dist')
    console.log('No harness in the export.')
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
