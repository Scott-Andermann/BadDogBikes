---
name: verify-project
description: "Repeatable iOS and Android journey verification for badDogBikes: confirms prerequisites, runs doctor check, and tracks feature journey status."
---

# verify-project

**Trigger:** `/verify-project` or any task requiring iOS or Android device journeys for badDogBikes.

Load before simulator or emulator work. Use T3 device tools and an installed development build. Do not use Expo Go or `expo run:*`.

Before writing, changing, or reviewing verification tests, read `~/.agents/skills/write-good-tests/SKILL.md`.

---

## 1. Prerequisites

Select the journey and target platform before checking prerequisites. For a run covering both platforms, apply shared blockers to both targeted runs. A platform-specific blocker affects only that platform.

**Before any early exit**, including setup, doctor, Metro, device, connection, and journey failures, finalize the affected run:

1. Save blocked journey evidence to the ignored local path in [Evidence conventions](#6-evidence-conventions). Name the unmet prerequisite or failed step, include the observed output or error, and cite the prerequisite issue when applicable. Include any doctor log path in the local journey evidence.
2. Set only the affected journey and platform cell to **blocked** in [features/README.md](features/README.md). Leave the other platform’s status intact when it is unaffected. Keep run-specific details and paths local.
3. Capture a screenshot if the device is available. Complete the evidence and matrix update even when a screenshot is impossible, and record why it was unavailable.

All journeys require the following before starting. See the journey matrix in [features/README.md](features/README.md) for per-journey prerequisites.

| # | Prerequisite | How to verify |
|---|---|---|
| 1 | Expo project manifest present | `ls package.json app.json` in project root |
| 2 | Dependencies installed | `ls node_modules/.bin/expo` |
| 3 | Development build installed on target device | Confirm the dev build was installed during setup. The device launch step confirms it opens. |
| 4 | T3 `device_list` returns the target device | `device_list` lists the simulator or emulator row |

Confirm the app ID in the branch under verification using `expo.ios.bundleIdentifier` and `expo.android.package` in `app.json`. Both are `com.baddogbikes.app` in the #2 scaffold.

**Development build must already be installed** before any journey begins. `npm start` starts Metro; it does not build or install the app. Building the dev build is a one-time setup step done outside this skill by a developer.

If the manifests are missing, record that the checkout lacks the #2 scaffold. If dependencies, the installed build, or the target device are missing, record the specific missing prerequisite. Finalize the affected run as blocked before stopping. A branch containing #2 can be verified before merge.

---

## 2. Doctor check

Run once per session before the first journey. Save results to `evidence/YYYY-MM-DD-HHMMSS-doctor-<platform>.txt` after confirming the evidence path is ignored as described below.

Read `package.json` first. Only run scripts listed there. No fallback commands.

| Script key | Command |
|---|---|
| `lint` | `npm run lint` |
| `typecheck` | `npm run typecheck` |
| `test` | `npm run test` |
| `format:check` | `npm run format:check` |

Record each command’s output and exit status. If a key is absent, record `<key> not in manifest; skipped`. For the scaffold and subsequent branches, any missing or failing check, including `format:check`, blocks verification and push. Finalize each affected run as blocked before stopping. Resolve the cause and rerun all four checks before attempting launch.

---

## 3. Device workflow

**T3 device tools only.** Never use `xcrun simctl`, `adb`, `idb`, or shell scripts for device discovery or control.

1. `device_list` — confirm target row; note `hostId` and `deviceId`.
2. `device_open(hostId, deviceId)` — returns an `agent-device` command. Save it; losing it means calling `device_open` again.
3. `npm start` in the project root to start Metro. Wait for readiness and note the development build URL and port printed for this checkout.
4. `agent-device open com.baddogbikes.app` — launches the installed dev build.
5. Use the returned command for every relaunch and device interaction, including taps, text entry and settings. Use `device_screenshot` to inspect the screen and capture evidence.
6. If the [Expo launcher](https://docs.expo.dev/develop/development-builds/use-development-builds/#the-launcher-screen) appears, select the development server matching this Metro session using the bound command. If discovery misses it, open the exact development build URL from step 3 with that command’s deep-link action. Accept the app-open prompt if shown. Even if the launcher is skipped, require a fresh bundle request from this target in the current checkout’s Metro output after opening the app. If absent, use the development build URL above to reconnect. Record the checkout SHA, port and matching platform bundle log line. Without that evidence, mark the journey blocked even if the home looks correct. If the client cannot connect, verify the host and port are reachable from the target, retry the connection once and record a connection blocker with the visible error if it persists.
7. If a device tool or its returned command fails: quote the error verbatim, follow its advice once, if still failing, finalize the affected run as blocked before stopping. Never retry via any shell route.

Never: scan a QR code with Expo Go, run `expo run:ios`, run `expo run:android`, or retry via `xcrun simctl` / `adb` after a device tool failure.

The launch journey needs no trainer or pairing. For trainer-dependent simulator journeys, use the Simulated Trainer once #4 lands.

---

## 4. Launch journey

See [features/launch.md](features/launch.md) for the full launch journey (verifies #2).

Run it on both iOS and Android **separately** before merging #2. Each platform requires its own evidence file. A passing run requires its own screenshot.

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

Followed by the numbered steps executed, the commands run, and any error output.

---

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
