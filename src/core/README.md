# Core logic

Keep training and game rules in plain TypeScript that runs without a phone, UI or Bluetooth connection. For example, the Ride Engine consumes timestamped samples and emits trainer controls: target watts (ERG), or a slope during Challenges. An adapter outside this directory translates those into trainer commands.

- Keep React, React Native, JSX, Unity, Expo and BLE dependencies in the app or its adapters. Pass time, randomness and device inputs into core through parameters or small interfaces.
- Use static imports and re-exports with relative paths to files inside this directory. Prefer an explicit path such as `./index` over an ambiguous directory name. Keep source files in ordinary, linted directories.
- Before adding an external dependency, check that it and its dependencies work without platform APIs. Review the exact package name in the [allowlist](../../tooling/eslint-plugin-core/index.js) and document why it belongs there.
- Run `npm run lint` and `npm test` before submitting a change. Review any new dependency chain, including modules re-exported through an index file.

ESLint catches common mistakes. It cannot prove the whole dependency tree is platform-independent. For example, an ignored file in a hidden directory can introduce a native dependency indirectly. Reviewers should trace unfamiliar imports and keep platform-specific work outside core even when lint passes.

## FIT activity export

`encodeFitActivity` accepts the Unix millisecond start and end of a finished or
forfeited Ride and its actual telemetry in chronological order. Supply at least
one sample within the ride bounds. Both outcomes export as indoor cycling using
the supplied end time. The encoder treats the ride as one continuous timed lap
and session.

FIT record timestamps are rounded down to whole seconds. Samples within the same
second retain their order and each gets a record. Power, cadence, and heart rate
are rounded to the nearest whole watt, rpm, and bpm. Missing heart rate uses
FIT's invalid value. The elapsed and timer duration fields retain millisecond
precision. The encoder rejects unrepresentable timestamps, nonpositive or
unrepresentable durations, and nonfinite or out-of-range sensor values.

See Garmin's [FIT protocol](https://developer.garmin.com/fit/protocol/) and
[activity file profile](https://developer.garmin.com/fit/articles/file-types/activity.html).
