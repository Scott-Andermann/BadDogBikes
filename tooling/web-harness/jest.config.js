// Runs the sample Ride generator. Jest is what can load the app's own modules in Node.
module.exports = {
  rootDir: '../..',
  watchman: false,
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tooling/web-harness/seed.gen.ts'],
}
