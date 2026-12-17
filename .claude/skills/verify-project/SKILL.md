# verify-project

**Trigger:** `/verify-project` or any task that requires running iOS or Android device journeys for badDogBikes.

Loaded before any simulator or emulator work. Outlines prerequisites, the doctor check, the launch journey, the feature journey matrix, evidence conventions, and cleanup. When device tools are available use the T3 device workflow; fall back to `agent-device` commands only after `device_open` has returned an agent command for the target device.

---

## 1. Prerequisites

All items must be satisfied before starting a device journey. Mark each **✓ met**, **✗ missing**, or **⊘ blocked** in your notes.

| # | Prerequisite | How to verify | Required by |
|---|---|---|---|
| 1 | Expo project manifest (`package.json` + `app.json`) | `ls package.json app.json` in project root | #2 |
| 2 | Dependencies installed | `ls node_modules/.bin/expo` | #2 |
| 3 | iOS Simulator available (macOS only) | `xcrun simctl list devices booted` | iOS launch |
| 4 | Android Emulator or device available | `adb devices` lists at least one online device | Android launch |
| 5 | Expo Go or development build installed on target | Device tool snapshot shows app icon, or `eas build` delivered a `.apk`/`.ipa` | #2 |
| 6 | T3 device_list returns target device | `device_list` lists the simulator/emulator row | iOS or Android journey |
| 7 | Simulated Trainer module present | `ls src/trainer/SimulatedTrainer.ts` (or equivalent) | #4, #5 |

If prerequisites 1–2 are unmet, **stop**. Record `blocked: #2 not merged` in the journey evidence file and exit the skill. All subsequent issues depend on these.

---

## 2. Doctor check

Run once per session before the first journey. Paste the results as `evidence/<date>-doctor.txt`.

```
# From project root — commands valid once #2 ships
npm run lint          # or: npx expo lint
npm run typecheck     # or: npx tsc --noEmit
npm run test          # or: npx jest --passWithNoTests
```

Until #2 ships these commands do not exist. Record `no package manifest; doctor skipped` and continue only if that is acceptable for the journey.

---

## 3. Device launch workflow

**Always** use the T3 device tools when available. Never drive simulators or emulators with `xcrun simctl`, `idb`, `adb`, or shell scripts unless device tools are unavailable and you document why.

### Step-by-step (iOS Simulator)

1. `device_list` — confirm an iOS Simulator row exists (note `hostId` and `deviceId`).
2. `device_open(hostId, deviceId)` — returns an `agent-device` command bound to the simulator. Save it; losing it means calling `device_open` again.
3. Run the app: use the returned `agent-device open <app>` command. Derive the app identifier from `app.json` once #2 ships.
4. `device_screenshot` — confirm the app opened without a crash screen.
5. Proceed with the journey steps below.
6. After the journey, close the app via `agent-device` or leave the simulator running for the next journey segment.

### Step-by-step (Android Emulator)

Same flow. `device_list` shows the emulator row. Use the `agent-device` command it returns for every tap, text entry, and screenshot.

### Launch command (derives from project — TBD until #2)

| When | Command |
|---|---|
| Development build (Expo) | `npx expo start --no-bundler` then sideload, **or** `npx expo run:ios` / `npx expo run:android` — confirm in `package.json` scripts once #2 ships |
| Expo Go | Open Expo Go on device, scan QR from Metro bundler |
| Simulated Trainer | No trainer hardware needed; pass `--trainer=simulated` env or equivalent config key — exact flag TBD from #4/#5 |

Do **not** invent commands. If the script key is absent from `package.json`, record `launch command unavailable` in evidence and stop.

---

## 4. Feature journey matrix

Track each journey as **planned**, **passed** (with evidence path), or **blocked** (with its unmet prerequisite issue number).

| Journey | Issue | iOS status | Android status | Prerequisite |
|---|---|---|---|---|
| **Launch — app opens without crash** | #17 | planned | planned | #2 |
| **Onboarding — FTP entry and estimated FTP** | #3 | planned | planned | #2, #3 |
| **Trainer connection — scan, pair, reconnect** | #3 | planned | planned | #2, #3 |
| **Ride setup — Level Type, duration, Depth, Dog** | #3 | planned | planned | #2, #3 |
| **Invalid input recovery — bad FTP, no trainer** | #3 | planned | planned | #2, #3 |
| **Endurance Level Type** | #4 | planned | planned | #2, #4 |
| **Threshold Level Type** | #5 | planned | planned | #2, #5 |
| **VO2 Max Level Type** | #5 | planned | planned | #2, #5 |
| **Ramp Test** | #6 | planned | planned | #2, #6 |
| **Surge — tap, limit, cap enforcement** | #4, #5 | planned | planned | #2, #4/#5 |
| **Challenge compliance and grading** | #4, #5 | planned | planned | #2, #4/#5 |
| **Recovery choices and countdown** | #4 | planned | planned | #2, #4 |
| **Recovery timeout auto-pick** | #4 | planned | planned | #2, #4 |
| **Map branching — route selection** | #4 | planned | planned | #2, #4 |
| **Shop nodes — Bones spend** | #4 | planned | planned | #2, #4 |
| **Boss encounter and Depth advance** | #4 | planned | planned | #2, #4 |
| **Pause — freeze Challenge clock** | #4, #5 | planned | planned | #2, #4/#5 |
| **Disconnect — auto-pause and resume** | #3 | planned | planned | #2, #3 |
| **Forfeit — Rewards kept, no Depth** | #4 | planned | planned | #2, #4 |
| **Persistence — FTP, Depth, Bones survive restart** | #3 | planned | planned | #2, #3 |
| **Rotation — portrait ↔ landscape during Ride** | #16 | planned | planned | #2, #16 |
| **Reduced motion** | #16 | planned | planned | #2, #16 |
| **FIT export — cancel and retry** | #15 | planned | planned | #2, #15 |
| **Physical FTMS trainer acceptance** | hardware | separate | separate | Physical hardware; keep independent work moving |
| **Frame rate — 60 fps during Race scene** | hardware/perf | separate | separate | Physical device; Skia profiling |
| **Manual Strava import acceptance** | manual | separate | separate | FIT export passing |

**Rows marked "separate"** are hardware-acceptance or manual steps. Do not block other journeys on them.

---

## 5. Evidence conventions

Store evidence under `evidence/` at the project root (create it; it is gitignored by default — add an explicit `.gitignore` entry when the project root gets one).

```
evidence/
  YYYY-MM-DD-<journey-slug>-ios.txt      # terminal output + steps taken
  YYYY-MM-DD-<journey-slug>-android.txt
  screenshots/
    YYYY-MM-DD-<journey-slug>-<step>.png  # from device_screenshot
```

Each `.txt` file starts with:
```
journey: <name>
date: YYYY-MM-DD
platform: ios | android
device: <simulator/emulator name from device_list>
status: passed | blocked
prerequisite (if blocked): #<issue>
```

Followed by the numbered steps executed, the commands run, and any error output. Keep it terse — the goal is traceability, not narrative.

---

## 6. Cleanup

After every device journey session:

1. Close the app via `agent-device` or stop Metro bundler (`Ctrl-C`).
2. Do not wipe simulator state between journeys — persistence journeys rely on it. Only reset when explicitly starting a fresh-install test: use `agent-device` reset options, not `xcrun simctl erase` / `adb shell pm clear`.
3. Stop any background Metro process you started.
4. Commit evidence files if they represent a passing or blocked result. Do not commit partial runs.

---

## 7. Accelerated clock (Simulated Trainer only)

When #4 and #5 ship and the Simulated Trainer is available, use a development-only accelerated clock to shorten long interval journeys in the simulator. **Never enable the accelerated clock on a physical device.** The flag and API are defined in those issues; update this section with the exact call once known.

---

## 8. Updating this skill

When a journey moves from **planned** to **passed** or **blocked**:
1. Update the status cell in the matrix above.
2. Add the evidence path in a note beside the row.
3. Commit the updated `SKILL.md` alongside the evidence file in the same PR.

When a new feature issue ships, add its journey row before closing that issue's PR.
