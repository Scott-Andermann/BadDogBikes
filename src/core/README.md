# Core logic

Keep domain logic here in platform-independent TypeScript. Static ES module imports and re-exports can use relative paths that resolve inside this directory or an exact package name on the pure dependency allowlist in the [ESLint rule](../../tooling/eslint-plugin-core/index.js). The allowlist currently contains `decimal.js`. Keep JSX elements and fragments in UI code. Keep platform dependencies in the app and its adapters.
