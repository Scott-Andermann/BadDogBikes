const path = require('node:path')
const { ESLint } = require('eslint')

const eslint = new ESLint()
const coreFile = 'src/core/nested/example.ts'

async function lint(source, filePath = coreFile) {
  const [result] = await eslint.lintText(source, { filePath })
  return result.messages
}

test.each([
  ['absolute app paths', `import ${JSON.stringify(path.resolve('App.tsx'))}`],
  ['Windows drive paths', String.raw`import 'C:\\project\\App.tsx'`],
  ['Windows network paths', String.raw`import '\\\\server\\project\\App.tsx'`],
  ['package self-references', "import 'bad-dog-bikes/App'"],
  ['Expo', "import 'expo'"],
  ['unlisted native packages', "import 'react-native-gesture-handler'"],
  ['unlisted package re-exports', "export * from 'expo-dev-client'"],
  ['pure package subpaths', "import 'decimal.js/internal'"],
  ['React', "import 'react'"],
  ['React subpaths', "import 'react/jsx-runtime'"],
  ['React Native', "import 'react-native'"],
  ['React Native subpaths', "import 'react-native/Libraries/Utilities/Platform'"],
  ['Skia', "import '@shopify/react-native-skia'"],
  ['Skia subpaths', "import '@shopify/react-native-skia/lib/module'"],
  ['BLE', "import 'react-native-ble-plx'"],
  ['BLE subpaths', "import 'react-native-ble-plx/src'"],
  ['Expo BLE subpaths', "import 'expo-ble/internal'"],
  ['relative paths escaping core', "import '../units/../../design/colors'"],
  ['relative named re-exports escaping core', "export { default } from '../../../App'"],
  ['relative star re-exports escaping core', "export * from '../../design/colors'"],
  ['native re-exports', "export { Platform } from 'react-native'"],
  ['inline TypeScript import types', "export type ReactNode = import('react').ReactNode"],
  ['computed require property', "module['require']('react-native')"],
  ['require', "require('@shopify/react-native-skia')"],
  [
    'TypeScript import equals',
    "import Skia = require('@shopify/react-native-skia'); export { Skia }",
  ],
  ['dynamic import', "export const load = () => import('react-native-ble-plx')"],
  ['computed dynamic import', 'export const load = (name: string) => import(name)'],
])('rejects %s in core', async (_kind, source) => {
  expect(await lint(source)).toEqual([
    expect.objectContaining({ severity: 2, message: expect.stringContaining('src/core') }),
  ])
})

test('rejects native imports even when a core file disables the import rule', async () => {
  const source = "/* eslint-disable core-boundary/core-imports */\nimport 'react-native'"
  expect(await lint(source)).toContainEqual(
    expect.objectContaining({ severity: 2, ruleId: 'core-boundary/core-imports' }),
  )
})

test('rejects types loaded through a triple-slash reference in core', async () => {
  const source = "/// <reference types='react' />\nexport type Node = React.ReactNode"
  expect(await lint(source)).toContainEqual(expect.objectContaining({ severity: 2 }))
})

test('rejects direct imports of the app entry point from core', async () => {
  expect(await lint("import '../../App'", 'src/core/example.ts')).toEqual([
    expect.objectContaining({ severity: 2, message: expect.stringContaining('src/core') }),
  ])
})

test('rejects imports that can resolve to a sibling of the core directory', async () => {
  expect(await lint("import '../core'", 'src/core/example.ts')).toEqual([
    expect.objectContaining({ severity: 2, message: expect.stringContaining('src/core') }),
  ])
})

test('allows static imports from core modules and pure packages', async () => {
  expect(await lint("import './units'; import '../shared'; import 'decimal.js'")).toEqual([])
})

test('allows explicit imports of the core index', async () => {
  expect(await lint("import '../core/index'", 'src/core/example.ts')).toEqual([])
})

test('allows native dependencies outside core', async () => {
  expect(await lint("import 'react-native'", 'src/design/example.ts')).toEqual([])
})

test.each([
  ['src/core/example.tsx', '<></>'],
  ['src/core/nested/example.tsx', '<View />'],
  ['src/core/example.jsx', '<View />'],
  ['src/core/nested/example.jsx', '<></>'],
  ['src/core/example.js', '<></>'],
])('rejects JSX in %s', async (filePath, jsx) => {
  expect(await lint(`export const view = ${jsx}`, filePath)).toEqual([
    expect.objectContaining({ severity: 2, message: expect.stringContaining('src/core') }),
  ])
})

test.each(['src/design/example.tsx', 'src/design/example.jsx'])(
  'allows JSX outside core in %s',
  async (filePath) => {
    expect(await lint('export const view = <><View /></>', filePath)).toEqual([])
  },
)
