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
      // Core logic must stay free of React Native, Skia, and BLE
      files: ['src/core/**/*.ts', 'src/core/**/*.tsx'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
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
                group: ['@shopify/react-native-skia'],
                message: 'src/core must not import Skia.',
              },
              {
                group: ['react-native-ble-plx', 'expo-ble', 'react-native-bluetooth*'],
                message: 'src/core must not import BLE.',
              },
            ],
          },
        ],
      },
    },
  ],
  ignorePatterns: ['node_modules/', '.expo/', 'dist/', 'android/', 'ios/'],
}
