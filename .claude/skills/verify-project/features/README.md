# Browser journeys

Run them as [the skill](../SKILL.md#2-run-the-web-build) says. The iOS matrix is in [ios.md](../ios.md#journeys).

## With steps of their own

**On-screen pads** means an export that has them: `npm run web:harness -- --pads`, or `npm run web:pads` ([how](../SKILL.md#2-run-the-web-build)). Riders' builds have none.

| Journey                                             | Needs                  |
| --------------------------------------------------- | ---------------------- |
| [Ride summaries and Delete this Ride](summaries.md) | Harness                |
| [Records Hall progress](records-hall.md)            | Harness                |
| [In-Ride callouts](callouts.md)                     | Harness                |
| [Race pause menu](race-pause-menu.md)               | On-screen pads         |
| [Time Trial](time-trial.md)                         | On-screen pads         |
| [Speed Trap cues](speed-trap-cues.md)               | Unity build            |
| [Race field size](race-field-size.md)               | Race lab, Unity build  |
| [Draft envelope](draft-envelope.md)                 | Harness, Unity build   |
| [Two-wide drafting](race-files.md)                  | Race lab, Unity and 2D |

## Others

| Journey                            | What must be true                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Every Ride type**                | A Training Ride of each Level Type, a Route Ride, a Race and the Ramp Test each reach their summary. A trainer disconnect pauses the Ride, and Resume waits for the trainer. Recovery offers an Upgrade, and a Boss win opens the next Depth. Shortcuts and Autopilot work, also after a pause in the middle of a Shortcut.                                                                    |
| **No trainer**                     | In the plain export, each Ride type and the Ramp Test ask for a trainer, and start on that screen once one connects. Settings has no Demo controls. `node tooling/web-journey/check-pads.js dist` walks this.                                                                                                                                                                                  |
| **Pairing with Web Bluetooth**     | One pick connects. Closing the picker changes nothing. "My trainer isn't listed" offers every device. A dropout pauses the Ride, and Resume works once the trainer is back. The last command is a flat road. After a reload it reconnects, or asks to pair again without `getDevices`.                                                                                                         |
| **FIT download**                   | A finished and a Forfeited Training Ride each download a valid file from the summary and, after a reload, from Ride history.                                                                                                                                                                                                                                                                   |
| **Backup and restore**             | Download, clear site data, restore: Rep, Rig, FTP, Depth, Chain and every Ride value match, compared by value (a restore may reorder fields). Declining, and a damaged file, change nothing. The same file can be chosen twice.                                                                                                                                                                |
| **3D loading**                     | Progress moves on a slow link. Blocked, stalled and wrongly cached files each give a reason, and "Try 3D again" recovers without a reload or losing progress. Needs the Unity build.                                                                                                                                                                                                           |
| **No Bluetooth**                   | Without Web Bluetooth, Settings says why and what to do, and each Ride type asks for a trainer. Nothing mentions the on-screen pads. Turning Bluetooth on clears the message.                                                                                                                                                                                                                  |
| **Keyboard only, Home to summary** | Home, setup, Ride and summary work with the keyboard. Every working key is named on screen, and nothing is cut off.                                                                                                                                                                                                                                                                            |
| **Phone Race and Route Ride**      | At 390 × 844 and 844 × 390 the elevation profile is a full-width strip at the bottom edge with your dot and the rivals' (the Ghost on a Time Trial), and banners, cards and pads sit above it. The map and the strip hide and show separately, and both start shown. The strip hides while paused. At 1440 × 900 the profile is inside the map and there is no strip. No speaker button shows. |
| **Achievements**                   | With the on-screen pads, race Overgrowth flat out into its first corner. The pop-up shows during the Race and steps aside for the next corner. The summary and the Records Hall list the same Achievement, and Rep goes up once. A locked one shows only its name. An older save counts its Rides once at launch.                                                                              |
| **Real trainer and strap**         | Needs a person and hardware: a fake device cannot show that resistance is felt.                                                                                                                                                                                                                                                                                                                |
