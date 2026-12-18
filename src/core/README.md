# Core logic

Keep training and game rules in plain TypeScript that runs without a phone, UI or Bluetooth connection. For example, the Ride Engine consumes timestamped samples and emits target watts. An adapter outside this directory translates those targets into trainer commands.

- Keep React, React Native, JSX, Skia, Expo and BLE dependencies in the app or its adapters. Pass time, randomness and device inputs into core through parameters or small interfaces.
- Use static imports and re-exports with relative paths to files inside this directory. Prefer an explicit path such as `./index` over an ambiguous directory name. Keep source files in ordinary, linted directories.
- Before adding an external dependency, check that it and its dependencies work without platform APIs. Review the exact package name in the [allowlist](../../tooling/eslint-plugin-core/index.js) and document why it belongs there.
- Run `npm run lint` and `npm test` before submitting a change. Review any new dependency chain, including modules re-exported through an index file.

ESLint catches common mistakes. It cannot prove the whole dependency tree is platform-independent. For example, an ignored file in a hidden directory can introduce a native dependency indirectly. Reviewers should trace unfamiliar imports and keep platform-specific work outside core even when lint passes.
