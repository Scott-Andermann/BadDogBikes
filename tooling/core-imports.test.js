const { ESLint } = require('eslint')

const eslint = new ESLint()
const coreFile = 'src/core/nested/example.ts'

async function lint(source, filePath = coreFile) {
  const [result] = await eslint.lintText(source, { filePath })
  return result.messages
}

test.each([
  ['React', "import 'react'"],
  ['React subpaths', "import 'react/jsx-runtime'"],
  ['React Native', "import 'react-native'"],
  ['React Native subpaths', "import 'react-native/Libraries/Utilities/Platform'"],
  ['Skia', "import '@shopify/react-native-skia'"],
  ['Skia subpaths', "import '@shopify/react-native-skia/lib/module'"],
  ['BLE', "import 'react-native-ble-plx'"],
  ['BLE subpaths', "import 'react-native-ble-plx/src'"],
  ['Expo BLE subpaths', "import 'expo-ble/internal'"],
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

test('allows static imports from core modules and pure packages', async () => {
  expect(await lint("import './units'; import 'decimal.js'")).toEqual([])
})

test('allows native dependencies outside core', async () => {
  expect(await lint("import 'react-native'", 'src/design/example.ts')).toEqual([])
})
