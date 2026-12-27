const fs = require('fs')
const os = require('os')
const path = require('path')
const checkAbsent = require('./check-absent')

let dir
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const put = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
  fs.writeFileSync(path.join(dir, name), text)
}

it('passes a clean export', () => {
  put('index.html', '<script src="/app.js"></script>')
  expect(() => checkAbsent(dir)).not.toThrow()
})

it('names a bundle file that has the harness in it', () => {
  put('index.html', '')
  put('_expo/static/js/web/app.js', 'const name = "Test Trainer"')
  expect(() => checkAbsent(dir)).toThrow(/app\.js/)
})

it('does not pass a folder that holds no export', () => {
  expect(() => checkAbsent(dir)).toThrow(/index\.html/)
})
