---
name: verify-project
description: Repeatable iOS and Android journey verification for badDogBikes. Load before any device journey: confirms prerequisites, runs the doctor check, launches a development build, and tracks each feature journey's status and evidence.
---

# verify-project

**Trigger:** `/verify-project` or any task requiring iOS or Android device journeys for badDogBikes.

Loaded before any simulator or emulator work. Outlines prerequisites, the doctor check, the launch journey, the feature journey matrix, evidence conventions, and cleanup. When device tools are available, use the T3 device workflow. Never call `device_open` without first calling `device_list` and confirming the target device is listed. If `device_open` or any device tool fails, quote the error verbatim, follow its advice once, and stop — do not retry via `xcrun simctl`, `adb`, or any other shell route.

Before writing or modifying any test scripts used during verification, read `~/.agents/skills/write-good-tests/SKILL.md`.

---

## 1. Prerequisites

Each journey has its own prerequisite set (see the matrix in §5). The items below must be satisfied before **any** journey.

| # | Prerequisite | How to verify | Notes |
|---|---|---|---|
| 1 | Expo project manifest present | `ls package.json app.json` in project root | Required by all journeys |
| 2 | Dependencies installed | `ls node_modules/.bin/expo` | Required by all journeys |
| 3 | iOS Simulator **or** Android emulator available | `xcrun simctl list devices booted` (iOS) **or** `adb devices` (Android) | One platform is enough — both are not required to start |
| 4 | Development build installed on target | Device tool snapshot shows the app icon, **not** the Expo Go icon | Dev build only; Expo Go is not supported (native BLE) |
| 5 | T3 `device_list` returns target device | `device_list` lists the simulator or emulator row | Required for all device journeys |

If prerequisites 1–2 are unmet, **stop**. Record `blocked: #2 not merged` in the journey evidence file and exit the skill. All subsequent issues depend on these.

The launch journey (§4) is specifically how you verify #2: run it on a branch containing #2's changes before the PR merges.

---

## 2. Doctor check

Run once per session before the first journey. Paste the results as `evidence/YYYY-MM-DD-HHMMSS-doctor-<platform>.txt`.

**Before running anything**, read `package.json` to confirm each script key exists. Only run scripts that appear in the manifest. Never invent script names, flags, or fallback commands not listed here.

```
# From project root — confirm each key exists in package.json first
npm run lint          # fallback if key absent: npx eslint .
npm run typecheck     # fallback if key absent: npx tsc --noEmit
npm run test          # fallback if key absent: npx jest --passWithNoTests
npm run format:check  # fallback if key absent: npx prettier --check .
```

If a script key is missing from `package.json`, record `<script> not in manifest; skipped` in the doctor evidence file and continue. Until #2 ships, no manifest scripts exist: record `no package manifest; doctor skipped` and continue only if that is acceptable for the journey.

Do not use unsupported CLI flags or invocations not documented in `package.json`. If a command is unavailable until a future issue ships, label it as such and skip it.

---

## 3. Device launch workflow

**Always** use the T3 device tools when available. Never drive simulators or emulators directly with `xcrun simctl`, `idb`, `adb`, or shell scripts unless device tools are unavailable and you document why.

**Development builds only.** Never use Expo Go. Expo Go cannot load native BLE code and is not a valid target for this project (per #2 acceptance criteria).

### Step-by-step (iOS Simulator)

1. `device_list` — confirm an iOS Simulator row exists; note `hostId` and `deviceId`.
2. `device_open(hostId, deviceId)` — returns an `agent-device` command bound to the simulator. Save it; losing it means calling `device_open` again.
3. Launch the app via the returned `agent-device open <bundle-id>` command. The bundle ID is in `app.json` (`ios.bundleIdentifier`) once #2 ships.
4. `device_screenshot` — confirm the app opened without a crash screen. The screenshot is evidence for the launch journey.
5. If `device_open` fails, quote the error verbatim and do not retry via any other route; report to the user.
6. After the journey, close the app via `agent-device` or leave the simulator running for the next segment.

### Step-by-step (Android Emulator)

Same flow. `device_list` shows the emulator row. Use the `agent-device` command it returns for every tap, text entry, and screenshot.

### Launch command (derives from project — unavailable until #2 merges)

| When | Command |
|---|---|
| Development build (Expo) | `npx expo run:ios` or `npx expo run:android` — confirm in `package.json` scripts once #2 ships |
| Simulated Trainer | No trainer hardware needed; exact flag TBD from #4 — do not invent this flag before #4 ships |

Do **not** scan a QR code with Expo Go or run `expo start` without a development build. Do not invent commands, flags, or config keys. If the script key is absent from `package.json`, record `launch command unavailable; blocked until #2` in evidence and stop.

---

## 4. Launch journey

**This journey verifies #2.** Run it against the branch containing #2's changes before the PR merges.

### Expected outcome

App opens to a placeholder home screen, as specified in #2 ("App launches on the iOS Simulator and an Android emulator showing a placeholder home screen"). No crash, no blank screen, no Metro bundler error overlay. Game UI is not expected; a placeholder screen passes.

### Steps

1. Complete prerequisites §1 items 1–5.
2. Run doctor check §2. Record `no package manifest; doctor skipped` if #2 not yet merged into the target branch.
3. `device_list` — confirm the target device row; note `hostId` and `deviceId`.
4. `device_open(hostId, deviceId)` — save the returned `agent-device` command.
5. Build and install the development build if not already present (`npx expo run:ios` / `npx expo run:android`).
6. `agent-device open <bundle-id>` — launch the app.
7. `device_screenshot` — capture the home screen.
8. Assert: screenshot shows a placeholder home screen. If the screenshot shows a crash dialog, blank screen, or Expo Go, the journey is **blocked**.

### Evidence

Save as:
- `evidence/YYYY-MM-DD-HHMMSS-launch-ios.txt` or `evidence/YYYY-MM-DD-HHMMSS-launch-android.txt`
- `evidence/screenshots/YYYY-MM-DD-HHMMSS-launch-ios-home.png` or `-android-home.png`

### Blockers

| Blocker | How to record |
|---|---|
| `package.json` or `app.json` missing | `blocked: #2 not merged — no manifest` |
| `node_modules` missing | `blocked: dependencies not installed` |
| No development build installed on device | `blocked: dev build not installed` |
| App crashes on launch | `blocked: launch crash — see screenshot` |
| `device_list` returns no matching row | `blocked: no simulator/emulator available` |

---

## 5. Feature journey matrix

Track each journey as **planned**, **passed** (with evidence path), or **blocked** (with its unmet prerequisite issue number). One platform is enough to begin — both need independent evidence when explicitly required.

Prerequisite numbers are the direct GitHub issue dependencies. All earlier issues in a chain are implied.

| Journey | Issue | iOS status | Android status | Prerequisite |
|---|---|---|---|---|
| **Launch — app opens without crash** | #2 | planned | planned | (none — verifies #2) |
| **Onboarding — FTP entry and estimated FTP** | #14 | planned | planned | #5, #12 |
| **Trainer connection — scan, pair, reconnect** | #8 | planned | planned | #4, #7, #16 |
| **Ride setup — Level Type, duration, Depth** | #7 | planned | planned | #3, #4, #5, #6 |
| **Dog selection** | #13 | planned | planned | #10, #12 |
| **Invalid input recovery — bad FTP** | #14 | planned | planned | #5, #12 |
| **Invalid input recovery — no trainer** | #8 | planned | planned | #4, #7, #16 |
| **Endurance Level Type** | #7 | planned | planned | #3, #4, #5, #6 |
| **Threshold Level Type** | #7 | planned | planned | #3, #4, #5, #6 |
| **VO2 Max Level Type** | #7 | planned | planned | #3, #4, #5, #6 |
| **Ramp Test** | #14 | planned | planned | #5, #12 |
| **Surge — tap, limit, cap enforcement** | #9 | planned | planned | #5, #7 |
| **Challenge compliance and grading** | #7 | planned | planned | #3, #4, #5, #6 |
| **Recovery choices and countdown** | #10 | planned | planned | #3, #6, #7 |
| **Recovery timeout auto-pick** | #10 | planned | planned | #3, #6, #7 |
| **Map branching — route selection** | #10 | planned | planned | #3, #6, #7 |
| **Shop nodes — Bones spend** | #13 | planned | planned | #10, #12 |
| **Boss encounter and Depth advance** | #10, #12 | planned | planned | #3, #6, #7 (Boss); #12 (Depth) |
| **Pause — freeze Challenge clock** | #5 | planned | planned | #3, #4 |
| **Disconnect — auto-pause and resume** | #5 | planned | planned | #3, #4 |
| **Forfeit — Rewards kept, no Depth** | #5 | planned | planned | #3, #4 |
| **Persistence — FTP, Depth, Bones survive restart** | #12 | planned | planned | #6, #7 |
| **Rotation — portrait ↔ landscape during Ride** | #11 | planned | planned | #7 |
| **Reduced motion** | #11 | planned | planned | #7 |
| **FIT export — cancel and retry** | #15 | planned | planned | #5, #7 |
| **Physical FTMS trainer acceptance** | hardware | separate | separate | Physical hardware; keep independent work moving |
| **Frame rate — 60 fps during Race scene** | #11 | separate | separate | Physical device; Skia profiling in #11 |
| **Manual Strava import acceptance** | manual | separate | separate | #15 passing |

**Rows marked "separate"** are hardware-acceptance or manual steps. Do not block other journeys on them. Physical BLE, frame-rate profiling, and manual Strava import are independent of simulator journeys.

---

## 6. Evidence conventions

Add `evidence/` to `.gitignore` immediately — before collecting any evidence. Keep local evidence out of git at all times; do not add evidence files to any commit.

```
evidence/
  YYYY-MM-DD-HHMMSS-<journey-slug>-ios.txt
  YYYY-MM-DD-HHMMSS-<journey-slug>-android.txt
  screenshots/
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-ios.png
    YYYY-MM-DD-HHMMSS-<journey-slug>-<step>-android.png
```

Include the time component (`HHMMSS`, local time) so multiple runs on the same day produce unique paths and do not overwrite each other.

Each `.txt` file starts with:
```
journey: <name>
date: YYYY-MM-DD
time: HHMMSS
platform: ios | android
device: <simulator/emulator name from device_list>
status: passed | blocked
prerequisite (if blocked): #<issue>
seed (if applicable): <integer or n/a>
```

Followed by the numbered steps executed, the commands run, and any error output. Keep it terse — the goal is traceability, not narrative.

---

## 7. Seed and state restoration

### Deterministic seeds (available once #10 ships)

The Run Generator accepts a seed for reproducible Maps. Record the seed used in every evidence file under the `seed:` key. Use seed `1` as the default for verification runs; change it only when reproducing a specific scenario.

Until #10 ships, no seed configuration exists. Record `seed: n/a` in evidence files.

### Restoring known app state

To reset to a known state before a journey:
- Use the app's own reset or clear-data flow when one exists.
- Use `agent-device` reset options when no in-app flow is available.
- **Never use `xcrun simctl erase` or `adb shell pm clear`** to restore state — these wipe the entire simulator or all app data and break persistence journeys that depend on state accumulated across sessions.
- When a fresh-install test is explicitly required, document the reset in the evidence file and note which subsequent journeys depend on the wiped state.

---

## 8. Cleanup

After every device journey session:

1. Close the app via `agent-device` or stop the Metro bundler (`Ctrl-C`).
2. Do not wipe simulator or emulator state between journeys. Persistence journeys rely on accumulated state.
3. Stop any background Metro process you started.
4. Commit evidence files only for passing or blocked (complete) results. Do not commit partial runs or intermediate screenshots. Evidence files must remain gitignored.

---

## 9. Accelerated clock (Simulated Trainer only)

When #4 and #5 ship and the Simulated Trainer is available, use a development-only accelerated clock to shorten long interval journeys in the simulator. **Never enable the accelerated clock on a physical device.** The exact flag and API are defined in those issues; update this section with the precise call once known. Do not invent this flag before #4 ships.

---

## 10. Updating this skill

When a journey moves from **planned** to **passed** or **blocked**:
1. Update the status cell in the matrix above.
2. Add the evidence path as a note beside the row.
3. Commit the updated `SKILL.md` alongside the evidence file in the same PR.

When a new feature issue ships, add its journey row before closing that issue's PR.
