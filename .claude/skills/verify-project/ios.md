# iOS runs

Use T3 device tools and an installed development build. Verify on iOS only: Android is outside the current scope, so start no Android build or emulator.

## Prerequisites

| #   | Prerequisite                                 | How to verify                                                |
| --- | -------------------------------------------- | ------------------------------------------------------------ |
| 1   | Expo project manifest present                | `ls package.json app.json` in the project root               |
| 2   | Dependencies installed                       | `ls node_modules/.bin/expo`                                  |
| 3   | Development build installed on target device | The build and install evidence below, before opening the app |
| 4   | T3 `device_list` returns the target device   | `device_list` lists the simulator row                        |

Read the app ID (`ios.bundleIdentifier`) from `APP_VARIANT=development npx expo config --json` in the checkout. The development build's ID differs from the one in `app.json`. Record it and use it in every device command that takes an app ID.

Use a clean checkout of the exact candidate revision. Before building, and again after launch before recording a pass, capture `git rev-parse HEAD` and `git status --porcelain --untracked-files=all`: require the expected SHA and empty status both times. Generate native projects from this revision when Git ignores them. If source changes or generated inputs from another revision could affect the result, record the blocker and repeat from clean sources. Preserve any existing edits. Make matrix updates in the checkout that holds this guide, or after checking the candidate.

Before launch, prove that the target has a development build from the revision under verification. Build from the verified checkout and install that artifact in place on the target. Record the full commit SHA, platform, app ID, target `hostId` and `deviceId`, artifact path or build ID, and the successful install log tying that artifact to the target. Reuse this evidence only if it shows the same artifact is still installed; otherwise build and install again. A matching app ID or a fresh Metro bundle alone does not prove where the native build came from.

Preserve app data when installing, and across runs and restarts. If provenance cannot be established or an in-place install fails, the run is blocked: never uninstall the app, clear its data or reset the target.

## Device workflow

Use T3 device tools for discovery and interaction. Native build and install commands are allowed during setup. Never use `xcrun simctl`, `adb`, `idb` or shell scripts to discover, launch or interact with the device, never use Expo Go, and never run `expo run:ios`.

1. `device_list`: confirm the target row and note `hostId` and `deviceId`.
2. `device_open(hostId, deviceId)` returns an `agent-device` command. Save it; losing it means calling `device_open` again.
3. Start a fresh Metro session in the candidate root with `npm start -- --dev-client --port <unused-port>`, a different port for each target. Record the development build URL and port. Connect only the selected device to this session.
4. With the build and install evidence recorded, run the bound command with `open <app-id> --relaunch --metro-port <unused-port>`.
5. Use that command for every relaunch and interaction, including taps, text entry and settings. Use `device_screenshot` to inspect the screen and capture evidence.
6. If the [Expo launcher](https://docs.expo.dev/develop/development-builds/use-development-builds/#the-launcher-screen) appears, select the server matching this Metro session with the bound command; if discovery misses it, open the exact URL from step 3 with that command's deep-link action and accept the prompt. Even without the launcher, require a fresh bundle request from this target in this Metro's output after opening the app, and confirm the connected server from the development menu or target-specific connection logs. A platform log line alone is not enough. Record the SHA, target, launch command, port, time and bundle log line. If the endpoint differs, another client connects or the session is ambiguous, retry with a fresh port; without this proof the journey is blocked, even if the home screen looks right. If the client cannot connect, check the host and port are reachable from the target, retry once, then record the visible error.
7. If a device tool or its command fails, quote the error verbatim and follow its advice once. If it still fails, the run is blocked. Never retry by a shell route.

Stop the Metro process you started when the session ends, and restore any settings you changed.

## Riding without hardware

Only a development build has Demo controls and the on-screen pads. Settings → Demo controls → **Who pedals a Training Ride** picks a simulated rider, and **Short Training Ride** makes each Challenge 60 s. Development builds have no accelerated clock yet ([#17](https://github.com/Scott-Andermann/BadDogBikes/issues/17)): run at normal speed, apart from **Race at ×3 speed** under Demo controls. Never accelerate physical hardware.

## Evidence

Follow the [skill's evidence conventions](SKILL.md#4-evidence), and add to each `.txt` file the device name from `device_list` (or `unavailable`), the build and install evidence and the Metro bundle evidence.

For a blocked run, also set only the affected cell to **blocked** below, keeping paths and run details in the local evidence.

## Journeys

**planned**, **passed** (with local evidence) or **blocked** (with the reason). Rows marked **separate** are acceptance checks of their own and do not gate simulator journeys.

The [browser journeys](features/README.md) can be walked on a device too, except those that need the harness or browser features (Web Bluetooth, downloads, Backup).

| Journey                                                        | iOS status                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Launch: see below                                              | passed (b79b94f)                                                            |
| Simulated distance: history, FIT, Race and Route               | blocked: no iOS device access or development build                          |
| [Time Trial](features/time-trial.md)                           | planned                                                                     |
| [Speed Trap cues](features/speed-trap-cues.md)                 | planned                                                                     |
| [Race field size](features/race-field-size.md)                 | planned                                                                     |
| [Two-wide drafting](features/race-files.md)                    | blocked: no iOS device access or development build                          |
| [Race pause menu](features/race-pause-menu.md)                 | planned                                                                     |
| Onboarding: FTP entry and estimated FTP                        | planned                                                                     |
| Invalid input recovery: bad FTP                                | planned                                                                     |
| Ride setup: Level Type, duration, Depth                        | planned                                                                     |
| Garage: choosing a Dog and Rig                                 | planned                                                                     |
| Endurance, Threshold and VO2 Max Rides                         | planned                                                                     |
| Ramp Test                                                      | planned                                                                     |
| Shortcuts: cap, hold to gain, each taken once                  | planned                                                                     |
| Challenge compliance and grading                               | planned                                                                     |
| Recovery choices, countdown and timeout auto-pick              | planned                                                                     |
| Boss and Depth advance                                         | planned                                                                     |
| Pause freezes the Challenge clock                              | planned                                                                     |
| Disconnect: auto-pause and resume                              | planned                                                                     |
| Forfeit: ridden samples and Rewards kept, no Depth             | planned                                                                     |
| Persistence: FTP, Depth and Rep survive restart                | planned                                                                     |
| Rotation during a Ride                                         | planned                                                                     |
| Reduce Motion                                                  | planned                                                                     |
| FIT export: cancel and retry                                   | planned                                                                     |
| Trainer connection: scan, pair, reconnect, retry               | separate: physical trainer and iPhone                                       |
| ERG on a physical trainer                                      | separate: physical hardware                                                 |
| Post-ride data on a real trainer and iPhone                    | separate: [#153](https://github.com/Scott-Andermann/BadDogBikes/issues/153) |
| Frame rate in a Race ([how](../../../docs/race-field-size.md)) | separate: physical iPhone                                                   |
| Manual Strava import                                           | separate: a person, after FIT export passes                                 |

### Launch

No trainer or pairing needed.

1. Do the doctor check, the prerequisites and the device workflow, including the connection proof in step 6. The development client launcher is an intermediate screen.
2. Inspect a `device_screenshot` for the home screen, or the FTP screen on a new install. A blank screen, crash or Metro error overlay blocks the launch.
3. Save evidence with the slug `launch`, and update the status above.
