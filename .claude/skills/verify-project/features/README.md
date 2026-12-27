# Journey matrix

Use the [verification skill](../SKILL.md) for shared setup and device steps. The issue column identifies the feature under verification. The prerequisite column lists its direct issue dependencies. Run each journey on a checkout that includes the feature under verification and its prerequisites.

Verify iOS only. Android entries are outside the current scope. Track iOS as **planned**, **passed** with local evidence, or **blocked** with the reason and prerequisite issue when applicable. Before stopping an attempted run, update the affected platform’s cell and record the blocker in local evidence. Keep evidence paths and logs in the ignored local evidence directory. Rows marked **separate** are independent acceptance checks and do not gate simulator journeys.

| Journey                                                     | Issue    | iOS status       | Android status | Prerequisite                                    |
| ----------------------------------------------------------- | -------- | ---------------- | -------------- | ----------------------------------------------- |
| [Launch — placeholder home](launch.md)                      | #2       | passed (b79b94f) | unverified     | None                                            |
| **Simulated distance — history, FIT, Race and Route**       | #80      | blocked          | unverified     | iOS device access and development build         |
| [Time Trial — ghost, records, restart](time-trial.md)       | #72      | planned          | unverified     | None                                            |
| [Speed Trap cues — card, sounds, mute](speed-trap-cues.md)  | #76      | planned          | unverified     | None                                            |
| [Race field size — 4 to 10 riders](race-field-size.md)      | #78      | planned          | unverified     | None                                            |
| [Two-wide drafting](race-files.md)                          | #105     | blocked          | unverified     | iOS device access and development build         |
| [Race pause menu](race-pause-menu.md)                       | #119     | planned          | unverified     | None                                            |
| **Onboarding — FTP entry and estimated FTP**                | #14      | planned          | planned        | #5, #12                                         |
| **Trainer connection — scan, pair, reconnect**              | #8       | separate         | separate       | Physical FTMS trainer and phone, #4, #7, #16    |
| **Ride setup — Level Type, duration, Depth**                | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **Dog selection**                                           | #13      | planned          | planned        | #10, #12                                        |
| **Invalid input recovery — bad FTP**                        | #14      | planned          | planned        | #5, #12                                         |
| **No trainer — retry pairing after restoring availability** | #8       | separate         | separate       | Physical phone and trainer, #4, #7, #16         |
| **Endurance Level Type**                                    | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **Threshold Level Type**                                    | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **VO2 Max Level Type**                                      | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **Ramp Test**                                               | #14      | planned          | planned        | #5, #12                                         |
| **Shortcuts — cap, hold to gain, each one taken once**      | #42      | planned          | planned        | #5, #7                                          |
| **Challenge compliance and grading**                        | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **Recovery choices and countdown**                          | #10      | planned          | planned        | #3, #6, #7                                      |
| **Recovery timeout auto-pick**                              | #10      | planned          | planned        | #3, #6, #7                                      |
| **Map branching — route selection**                         | #10      | planned          | planned        | #3, #6, #7                                      |
| **Shop nodes — Bones spend**                                | #13      | planned          | planned        | #10, #12                                        |
| **Boss encounter and Depth advance**                        | #10, #12 | planned          | planned        | #3, #6, #7 (Boss); #12 (Depth)                  |
| **Pause — freeze Challenge clock**                          | #5       | planned          | planned        | #3, #4                                          |
| **Disconnect — auto-pause and resume**                      | #5       | planned          | planned        | #3, #4                                          |
| **Forfeit — quit and retain ridden samples**                | #7       | planned          | planned        | #3, #4, #5, #6                                  |
| **Forfeit — Rewards kept, no Depth after restart**          | #12      | planned          | planned        | #5, #6, #7                                      |
| **Persistence — FTP, Depth, Bones survive restart**         | #12      | planned          | planned        | #6, #7                                          |
| **Rotation — portrait ↔ landscape during Ride**             | #11      | planned          | planned        | #7                                              |
| **Reduced motion**                                          | #11      | planned          | planned        | #7                                              |
| **FIT export — cancel and retry**                           | #15      | planned          | planned        | #5, #7                                          |
| **Physical FTMS probe and ERG acceptance**                  | #16, #8  | separate         | separate       | Physical hardware; keep independent work moving |
| **Frame rate — 60 fps during Race scene**                   | #41      | separate         | separate       | Physical device; Unity profiling in #41         |
| **Manual Strava import acceptance**                         | manual   | separate         | separate       | #15 passing                                     |

## Web check of the joined Ride (#42)

iOS Ride journeys are blocked on Unity's iOS Build Support, which builds the `UnityFramework` the app needs. Until then their iOS status stays **planned**. On 2026-12-19 these passed in the web build with simulated riders:

- A short demo Ride of each Level Type, from Home to the summary.
- Shortcuts and Autopilot, and a pause in the middle of a Shortcut.
- Trainer disconnect: the Ride pauses, and Resume waits for the trainer.
- Upgrade choice in Recovery, and the next Depth after a Boss win.

## Browser journeys (#91)

Desktop Chrome is supported ([ADR 0010](../../../../docs/adr/0010-support-desktop-chrome.md)). These need no simulator and no Metro session: export with `npx expo export --platform web`, serve the folder on `localhost`, and drive Chrome with a **new temporary profile**, never the rider's own, because their progress lives in it. Use a 1440 × 900 window. Build Unity first (`docs/unity-build.md`, Web), or every Ride is drawn in 2D.

Script these with [`tooling/web-journey/driver.js`](../../../../tooling/web-journey/driver.js), which serves the export, opens the temporary profile and reaches a Race on the pads. `npm run web:smoke` checks that it still matches the app. When a journey needs a new path through the app, add it to the driver.

For a fake trainer and strap, a fast clock or saved Rides, use [`tooling/web-harness`](../../../../tooling/web-harness/README.md): `npm run web:harness`.

| Journey                                 | Issue | What must be true                                                                                                                                                                                                                                                                                     |
| --------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pairing with a fake Web Bluetooth**   | #93   | One pick connects. Closing the picker changes nothing. "My trainer isn't listed" offers every device. A dropout pauses the Ride, and Resume works once the trainer is back. The last command is a flat road. After a reload it reconnects, or asks to pair again without `getDevices`.                |
| **FIT download**                        | #95   | A finished and a Forfeited Training Ride each download a valid file from the summary and, after a reload, from Ride history.                                                                                                                                                                          |
| **Backup and restore**                  | #98   | Download, clear site data, restore: Rep, Rig, FTP, Depth, Chain and every Ride value match. Declining, and a damaged file, change nothing. The same file can be chosen twice.                                                                                                                         |
| **3D loading**                          | #97   | Progress moves on a slow link. Blocked, stalled and wrongly cached files each give a reason, and "Try 3D again" recovers without a reload or losing progress.                                                                                                                                         |
| **No Bluetooth**                        | #97   | Without Web Bluetooth, Settings says why and what to do, and a Ride works on the pads. Turning Bluetooth on clears the message.                                                                                                                                                                       |
| **Home to summary, with keyboard only** | #97   | Home, setup, Ride and summary work with the keyboard. Every working key is named on screen, and nothing is cut off.                                                                                                                                                                                   |
| **Achievements**                        | -     | On the pads, race Overgrowth flat out into its first corner. The pop-up shows during the Race and steps aside for the next corner. The summary and the Records Hall list the same Achievement, and Rep goes up once. A locked one shows only its name. An older save counts its Rides once at launch. |
| **Real trainer and strap**              | #94   | Needs a person and hardware. A fake device cannot show that resistance is felt.                                                                                                                                                                                                                       |

Compare restored Rides by value, not as text: a restore may save the fields in another order.
