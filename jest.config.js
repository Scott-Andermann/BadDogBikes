const testPathIgnorePatterns = [
  '/node_modules/',
  '<rootDir>/(?:\\.expo|\\.expo-shared|dist|web-build|build|ios|android|evidence)/',
]

module.exports = {
  watchman: false,
  projects: [
    {
      displayName: 'tooling',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/tooling/**/*.test.js'],
      testPathIgnorePatterns,
    },
    {
      displayName: 'app',
      preset: 'jest-expo',
      testPathIgnorePatterns: [...testPathIgnorePatterns, '<rootDir>/tooling/'],
    },
  ],
}
