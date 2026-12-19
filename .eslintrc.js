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
      files: ['**/*.jsx'],
      parserOptions: { sourceType: 'module', ecmaFeatures: { jsx: true } },
    },
    {
      files: ['src/core/**/*.{js,jsx,ts,tsx}'],
      noInlineConfig: true,
      plugins: ['core-boundary'],
      parserOptions: { sourceType: 'module', ecmaFeatures: { jsx: true } },
      rules: {
        'core-boundary/core-imports': 'error',
        'no-restricted-syntax': [
          'error',
          {
            selector: 'JSXElement, JSXFragment',
            message: 'Keep JSX elements and fragments outside src/core.',
          },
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
      },
    },
    {
      files: ['src/core/**/*.{ts,tsx}'],
      rules: {
        '@typescript-eslint/triple-slash-reference': [
          'error',
          { lib: 'never', path: 'never', types: 'never' },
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
    '/public/',
    '/unity/',
    '/.superpowers/',
  ],
}
