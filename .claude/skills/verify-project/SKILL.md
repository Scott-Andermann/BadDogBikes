---
name: verify-project
description: 'Repeatable iOS and browser journey verification for badDogBikes: confirms prerequisites, runs doctor check, and tracks feature journey status.'
---

# verify-project

**Trigger:** `/verify-project` or any task requiring iOS device journeys for badDogBikes.

Load before simulator or emulator work. Use T3 device tools and an installed development build. Do not use Expo Go or `expo run:*`.

Before writing, changing, or reviewing verification tests, read `~/.agents/skills/write-good-tests/SKILL.md`.

When reviewing a change, read [CODING_STANDARDS.md](../../../CODING_STANDARDS.md).

---

## 1. Prerequisites

For the web app in Chrome, use the [browser journeys](features/README.md#browser-journeys-91); the device steps below do not apply to them.

On devices, verify only on iOS. Android is outside the current scope. Leave its matrix entries unverified and do not start an Android build or emulator.

**Before any early exit**, including setup, doctor, Metro, device, connection, and journey failures, finalize the affected run:

1. Save blocked journey evidence to the ignored local path in [Evidence conventions](#6-evidence-conventions). Name the unmet prerequisite or failed step, include the observed output or error, and cite the prerequisite issue when applicable. Include any doctor log path in the local journey evidence.
2. Set only the affected journey and platform cell to **blocked** in [features/README.md](features/README.md). Leave the other platform’s status intact when it is unaffected. Keep run-specific details and paths local.
3. Capture a screenshot if the device is available. Complete the evidence and matrix update even when a screenshot is impossible, and record why it was unavailable.

All journeys require the following before starting. See the journey matrix in [features/README.md](features/README.md) for per-journey prerequisites.

| #   | Prerequisite                                 | How to verify                                                       |
| --- | -------------------------------------------- | ------------------------------------------------------------------- |
| 1   | Expo project manifest present                | `ls package.json app.json` in project root                          |
| 2   | Dependencies installed                       | `ls node_modules/.bin/expo`                                         |
| 3   | Development build installed on target device | Verify the build and install evidence below before opening the app. |
| 4   | T3 `device_list` returns the target device   | `device_list` lists the simulator or emulator row                   |

Read the selected platform’s app ID from `APP_VARIANT=development npx expo config --json` in the checkout: `ios.bundleIdentifier` for iOS or `android.package` for Android. The development build’s ID differs from the one in `app.json`. Record it and use that value in every device command that takes an app ID. A missing ID blocks the affected platform.

Use a clean checkout of the exact candidate revision. Before building and again after launch before recording a pass, capture `git rev-parse HEAD` and `git status --porcelain --untracked-files=all`. Require the expected SHA and empty status both times. Generate native projects from this revision when they are ignored by Git. If source changes or generated inputs from another revision could affect the result, record the blocker and repeat from clean sources. Preserve any existing edits. Keep matrix updates in the verification guide checkout or defer them until after checking the candidate.

Before launch, prove that the selected target has a development build from the revision under verification. During setup, build from the verified checkout and install that artifact in place on the selected target. Record the full commit SHA, platform, app ID, target `hostId` and `deviceId`, artifact path or build ID, and successful install log tying that artifact to the target. Reuse setup evidence only if it establishes that the same artifact is still installed. Otherwise, build and install again. A matching app ID or fresh Metro bundle alone cannot establish native build provenance.

Preserve app data during installation. If provenance cannot be established or an in-place install fails, finalize the affected run as blocked. Never uninstall the app, clear its data, or reset the target to complete setup.

If the manifests are missing, record that the checkout lacks the #2 scaffold. If dependencies, the installed build, or the target device are missing, record the specific missing prerequisite. Finalize the affected run as blocked before stopping. A branch containing #2 can be verified before merge.

---

## 2. Doctor check

Run once per session before the first journey. Save results to `evidence/YYYY-MM-DD-HHMMSS-doctor-<platform>.txt` after confirming the evidence path is ignored as described below.

Read `package.json` first. Only run scripts listed there. No fallback commands.

| Script key     | Command                |
| -------------- | ---------------------- |
| `lint`         | `npm run lint`         |
| `typecheck`    | `npm run typecheck`    |
| `test`         | `npm run test`         |
| `format:check` | `npm run format:check` |

Record each command’s output and exit status. If a key is absent, record `<key> not in manifest; skipped`. For the scaffold and subsequent branches, any missing or failing check, including `format:check`, blocks verification and push. Finalize each affected run as blocked before stopping. Resolve the cause and rerun all four checks before attempting launch.

---

## 3. Device workflow

**Use T3 device tools for discovery and interaction.** Native build and installation commands are allowed during setup. Never use `xcrun simctl`, `adb`, `idb`, or shell scripts to discover, launch, or interact with the device.

1. `device_list` — confirm target row; note `hostId` and `deviceId`.
2. `device_open(hostId, deviceId)` — returns an `agent-device` command. Save it; losing it means calling `device_open` again.
3. Start a fresh Metro session in the candidate root with `npm start -- --dev-client --port <unused-port>`. Reserve a different port for each target. Record the development build URL and port. Only connect the selected device to this session.
4. Once the native build and install evidence is recorded for this target, run the bound command with `open <app-id> --relaunch --metro-port <unused-port>` using the port from step 3, substituting the selected platform’s verified manifest value.
5. Use the returned command for every relaunch and device interaction, including taps, text entry and settings. Use `device_screenshot` to inspect the screen and capture evidence.
6. If the [Expo launcher](https://docs.expo.dev/develop/development-builds/use-development-builds/#the-launcher-screen) appears, select the development server matching this Metro session using the bound command. If discovery misses it, open the exact development build URL from step 3 with that command’s deep-link action. Accept the app-open prompt if shown. Even if the launcher is skipped, require a fresh bundle request from this target in the current checkout’s Metro output after opening the app. If absent, use the development build URL above to reconnect. Record the checkout SHA, bound target and launch command, port, time and matching platform bundle log line. Confirm the connected server on the selected device through the development menu or target-specific connection logs and record that evidence. A platform log line alone is insufficient. If the endpoint differs, another client connects or the session is ambiguous, block the result and retry with a fresh dedicated port. Without that evidence, mark the journey blocked even if the home looks correct. If the client cannot connect, verify the host and port are reachable from the target, retry the connection once and record a connection blocker with the visible error if it persists.
7. If a device tool or its returned command fails: quote the error verbatim, follow its advice once, if still failing, finalize the affected run as blocked before stopping. Never retry via any shell route.

Never: scan a QR code with Expo Go, run `expo run:ios`, run `expo run:android`, or retry via `xcrun simctl` / `adb` after a device tool failure.

The launch journey needs no trainer or pairing. For trainer-dependent simulator journeys, use the Simulated Trainer once #4 lands.

---

## 4. Launch journey

See [features/launch.md](features/launch.md) for the full launch journey (verifies #2).

Run the launch journey on the iOS Simulator before merging #2. Record local evidence and a screenshot of the placeholder home.

---

## 5. Feature journeys

See [features/README.md](features/README.md) for the full journey matrix, issue dependencies, and status tracking.

---

## 6. Evidence conventions

Keep evidence local. Before writing any evidence, confirm `git check-ignore -q -- evidence/example.txt` succeeds. If needed, add `/evidence/` to the local exclude file reported by `git rev-parse --git-path info/exclude`, then recheck. Confirm output paths are ignored before saving.

```
evidence/
  YYYY-MM-DD-HHMMSS-<journey-slug>-ios.txt
  YYYY-MM-DD-HHMMSS-<journey-slug>-android.txt
  screenshots/
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-ios.png
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-android.png
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-web.png
```

Each `.txt` file starts with:

```
journey: <name>
date: YYYY-MM-DD
time: HHMMSS
platform: ios | android
device: <simulator/emulator name from device_list, or unavailable>
status: passed | blocked
blocker (if blocked): <unmet prerequisite or observed failure, with issue if applicable>
seed (if applicable): <integer or n/a>
```

Followed by the numbered steps executed, the commands run, the native build and install evidence, the Metro bundle evidence, and any error output.

---

Screenshots shown in a PR are the exception: commit them to `.github/pr-evidence/` and embed them as `https://github.com/Scott-Andermann/BadDogBikes/blob/<sha>/.github/pr-evidence/<name>?raw=true`.

## 7. Seed and state restoration

Record the seed in every evidence file under the `seed:` key. Use seed `1` as the default for verification runs. Until #10 ships, record `seed: n/a`.

Restore settings you changed using the app or the returned device command. Preserve installed app data across runs and restarts, especially for persistence journeys. Stop the Metro process you started when the session ends.

---

## 8. Accelerated clock

Issues #4 and #5 provide clock injection seams. A later slice of [#17](https://github.com/Scott-Andermann/BadDogBikes/issues/17) will implement the accelerated clock setup and define its flag for development builds using the Simulated Trainer. Until that slice ships, run journeys at normal speed. Never accelerate physical hardware.

---

## 9. Updating this skill

When a journey status changes:

1. Update the status cell in [features/README.md](features/README.md).
2. Keep run-specific paths and details in the ignored local evidence directory.
3. When a new feature issue ships, add its journey row before closing that issue's PR.
