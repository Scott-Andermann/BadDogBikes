---
name: verify-project
description: 'Run Bad Dog Bikes and check its journeys, in the web build in Chrome or on the iOS simulator. Use to verify a change in the running app, walk a journey, or take PR screenshots.'
---

# verify-project

Verify in the **browser**: the web build in Chrome. Read [ios.md](ios.md) as well when the user asks for a simulator or iPhone run, or the change can only show there (native modules, iOS Bluetooth, the share sheet).

Before writing, changing or reviewing tests, read `~/.agents/skills/write-good-tests/SKILL.md`. When reviewing a change, read [CODING_STANDARDS.md](../../../CODING_STANDARDS.md).

## 1. Doctor check

Once per session, before the first journey: `npm run check`, which runs what CI's `check` job runs. Save the output to `evidence/YYYY-MM-DD-HHMMSS-doctor-<web|ios>.txt` (see [Evidence](#4-evidence)). A failing check blocks verification and push: record it, fix the cause and run it again. If `node_modules` is missing, `npm ci` first.

## 2. Run the web build

| Need                                             | Use                                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A trainer and strap, a fast clock or saved Rides | [`tooling/web-harness`](../../../tooling/web-harness/README.md): `npm run web:harness`, or `openHarness()` in a script                                        |
| A new rider, or the plain export                 | [`tooling/web-journey/driver.js`](../../../tooling/web-journey/driver.js): `npx expo export --platform web --clear`, then `openGame()` in a script            |
| The on-screen pads or Demo controls              | `npm run web:harness -- --pads`, or `npm run web:pads` then `openGame({ dist: 'build/web-pads' })`. `npm run web:smoke` checks the driver still works on them |

Riders' builds have **no on-screen pads and no Demo controls**: only development builds and web exports made with `EXPO_PUBLIC_PADS=1` do ([pads.ts](../../../src/app/pads.ts)). Never export with the pads to `dist/`. Export with `--clear`, as Metro caches the flag. CI runs `node tooling/web-journey/check-pads.js dist` against the plain export.

- Drive Chrome with a **new temporary profile, never the rider's own**: their progress lives in it. Both tools do this. Use a 1440 × 900 window.
- Unity draws the Rides only if it was built first ([docs/unity-build.md](../../../docs/unity-build.md), Web). Without it they are drawn in 2D: say which you saw.
- When a journey needs a new path through the app, add it to the driver.
- A notice during a Ride lasts a few seconds of the app's clock, a blink on a fast one. `window.harness.freezeAt('<text>')` stops the clock on it for a screenshot; `resume()` carries on.

## 3. Journeys

[features/README.md](features/README.md) lists the browser journeys. Run the ones your change touches. When a feature ships, add its journey there in the same PR.

## 4. Evidence

Keep evidence local, in `evidence/`. Before writing any, make `git check-ignore -q -- evidence/example.txt` succeed, adding `/evidence/` to the file `git rev-parse --git-path info/exclude` names if needed.

```
evidence/
  YYYY-MM-DD-HHMMSS-<journey-slug>-<web|ios>.txt
  screenshots/
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-<web|ios>.png
```

Each `.txt` file starts with the following, then the steps run, the commands and any error output:

```
journey: <name>
date: YYYY-MM-DD
time: HHMMSS
platform: web | ios
status: passed | blocked
blocker (if blocked): <unmet prerequisite or observed failure, with the issue if there is one>
seed: <Race lab seed, 1 unless the journey needs another; n/a without the Race lab>
```

A run that stops early, for any reason, still gets its file with `status: blocked`, and a screenshot or why there is none.

Screenshots for a PR are the exception to keeping evidence local: read [.github/pr-evidence/README.md](../../../.github/pr-evidence/README.md) for the format and size, commit them there, and embed them as `https://github.com/Scott-Andermann/BadDogBikes/blob/<sha>/.github/pr-evidence/<name>?raw=true`. Use made-up Rides only, such as the harness's samples.
