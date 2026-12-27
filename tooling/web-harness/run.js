// npm run web:harness: exports the web app, makes sample Rides and serves both on localhost.
const path = require('path')
const { parseArgs } = require('util')
const {
  exportWeb,
  makeSeed,
  serveHarness,
  exportDir,
  padsExportDir,
  seedFile,
} = require('./harness')

const { values } = parseArgs({
  options: {
    dist: { type: 'string' }, // serve this export, such as one of the base branch
    'skip-export': { type: 'boolean' }, // serve the last export again
    'no-seed': { type: 'boolean' },
    pads: { type: 'boolean' }, // with the on-screen pads and Demo controls, unlike riders' builds
    port: { type: 'string', default: '0' },
  },
})

async function main() {
  if (!values.dist && !values['skip-export']) exportWeb({ pads: values.pads })
  if (!values['no-seed']) makeSeed()
  const server = await serveHarness({
    dist: values.dist ? path.resolve(values.dist) : values.pads ? padsExportDir : exportDir,
    seed: values['no-seed'] ? null : seedFile,
    port: Number(values.port),
  })
  console.log(`\nHarness: http://127.0.0.1:${server.address().port}/  (Ctrl-C to stop)`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
