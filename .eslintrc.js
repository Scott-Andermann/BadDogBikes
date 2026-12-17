module.exports = {
  root: true,
  env: { node: true, es2022: true },
  extends: ['eslint:recommended'],
  overrides: [
    {
      files: ['**/*.ts', '**/*.tsx'],
      parser: '@typescript-eslint/parser',
      parserOptions: { ecmaFeatures: { jsx: true } },
      plugins: ['@typescript-eslint'],
      extends: ['plugin:@typescript-eslint/recommended'],
      rules: {
        '@typescript-eslint/no-require-imports': 'off',
      },
    },
    {
      files: ['tooling/**/*.test.js'],
      env: { jest: true },
    },
    {
      files: ['src/core/**/*.{js,jsx,ts,tsx}'],
      plugins: ['core-boundary'],
      parserOptions: { ecmaFeatures: { jsx: true } },
      rules: {
        'core-boundary/no-external-relative-imports': 'error',
        'no-restricted-syntax': [
          'error',
          {
            selector: [
              'Identifier[name="require"]',
              'MemberExpression[property.value="require"]',
              'TSExternalModuleReference',
              'ImportExpression',
              'TSImportType',
            ].join(', '),
            message: 'Use static ES module imports in src/core.',
          },
        ],
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['react', 'react/*'],
                message: 'src/core must not import React.',
              },
              {
                group: [
                  'react-native',
                  'react-native/*',
                  '@react-native/*',
                  '@react-native-community/*',
                ],
                message: 'src/core must not import React Native.',
              },
              {
                group: ['@shopify/react-native-skia', '@shopify/react-native-skia/*'],
                message: 'src/core must not import Skia.',
              },
              {
                group: ['react-native-ble-*', 'expo-ble', 'expo-ble/*', 'react-native-bluetooth*'],
                message: 'src/core must not import BLE.',
              },
            ],
          },
        ],
      },
    },
  ],
  ignorePatterns: [
    '/node_modules/',
    '/.expo/',
    '/.expo-shared/',
    '/dist/',
    '/web-build/',
    '/build/',
    '/android/',
    '/ios/',
    '/evidence/',
  ],
}
