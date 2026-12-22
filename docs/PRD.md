# PRD: badDogBikes v1 — Indoor Cycling Roguelike

> Triage: `needs-triage` (no issue tracker yet; apply this label when published)

Vocabulary follows [GLOSSARY.md](../GLOSSARY.md). Respects [ADR 0001](adr/0001-game-never-compromises-the-workout.md) and [ADR 0003](adr/0003-unity-race-scene-in-expo.md).

## Problem Statement

Structured indoor training is effective but boring. Riders staring at an ERG workout graph lose motivation, skip sessions, or bail early on hard intervals. Existing gamified platforms either turn training into free-form racing (where the game undermines the prescribed workout) or bolt a thin points layer onto a workout player. Riders who want real progressive training *and* a game worth coming back to have nothing built for them, especially on a phone, which is the screen most riders already have on the bike.

## Solution

An app for phones and desktop Chrome that controls the rider's smart trainer in ERG mode through a real training Plan, while playing a roguelike game on top of it. The rider picks a Level Type (Endurance, Threshold, VO2 Max), a duration and a Depth; the app builds the Plan and generates a Run: a branching Map of Nodes where every hard interval is a Challenge, a race against an NPC Rival Dog, ending in a Region Boss. Compliance with the Plan decides each Pass; opt-in Shortcuts are how the rider plays for higher-Grade Rewards. Between Challenges, during Recovery, the rider picks Upgrades, visits Shops and resolves Events. Beating a Boss pushes the rider one Depth deeper into that Level Type's Region, which brings tougher NPCs and harder Plans: progressive overload, delivered as game progression. The game can make the ride harder by opt-in, but never easier than the Plan, and a Run never ends before the Ride does. Everything is styled in a retro neon, Tron-like 2.5D look with Dogs as characters.

## User Stories

### Setup and trainer connection

1. As a new rider, I want to enter my FTP on first launch, so that my first Plan has correct watt targets.
2. As a new rider who doesn't know my FTP, I want the app to estimate it from my weight, so that I can start riding immediately.
3. As a new rider, I want the app to strongly suggest a Ramp Test as my first Ride, so that my FTP becomes accurate quickly.
4. As a new rider, I want every Level Type unlocked from the start, so that I'm not forced through a tutorial before training.
5. As a rider, I want to scan for and connect to my FTMS smart trainer over Bluetooth, so that the app can control resistance.
6. As a rider, I want the app to remember my trainer, so that it reconnects automatically next time. In Chrome this lasts while the page is open; after a reload I may have to pair again.
7. As a rider, I want to optionally pair a Bluetooth heart rate strap, so that I can see my heart rate during the Ride.
8. As a rider, I want a clear message when my trainer doesn't support FTMS control, so that I understand why the app can't drive it.
9. As a rider, I want to see live power, cadence and (if paired) heart rate before starting, so that I know the sensors work.

### Choosing a Ride

10. As a rider, I want to pick a Level Type (Endurance, Threshold, VO2 Max), so that the Ride matches today's training goal.
11. As a rider, I want to pick a target duration from the options for that Level Type (Endurance 45/60/90/120 min; Threshold and VO2 Max 30/45/60/75 min), so that the Ride fits my schedule.
12. As a rider, I want to pick a Depth up to the deepest I've reached in that Region, so that I can choose an easier day when I'm tired.
13. As a rider, I want to see a summary of the Plan (Challenge count, target zones, total time) before starting, so that I know what I'm committing to.
14. As a rider, I want to pick my Rig (Dog, Bike and Accessories), so that I ride with the stats and perks I prefer.

### During the Ride

15. As a rider, I want to set my own power during a Challenge, with the Plan as the floor, so that I can always ride harder to catch my Rival. ERG is used outside Challenges ([ADR 0004](adr/0004-challenges-do-not-use-erg.md)).
16. As a rider, I want a warm-up before the first Challenge, so that I'm ready for hard efforts.
17. As a rider, I want the Map preview shown during the warm-up, so that I can plan my route without wasting Recovery time.
18. As a rider, I want each Challenge shown as a neon race between my Dog and a Rival, so that a hard interval feels like a contest instead of a countdown.
19. As a rider, I want the race visuals to reflect how well I'm tracking the target, so that I get instant feedback on my effort.
20. As a rider, I want Shortcuts to appear at random moments during a Challenge and be taken with one tap on a large target, so that I can use them at VO2 effort without fine motor control.
21. As a rider, I want a Shortcut to raise my target by +10% for 20–30 seconds and gain me ground for every second I hold it, so that gaining on the Rival costs real effort.
22. As a rider, I want each Shortcut to stay open only briefly and to be optional, so that taking one is a tactical decision. Missing the raised target never costs me the Pass while I stay on the Plan.
23. As a rider, I want Shortcut targets capped at about 150% of FTP, so that combining a Shortcut with a VO2 target can't produce an unsafe load.
24. As a rider, I want to see my current Grade outlook during a Challenge, so that I know whether a Shortcut is worth it.
25. As a rider, I want Recovery to be the only phase that asks me for choices, so that I'm never asked to make decisions mid-effort.
26. As a rider, I want at most three large options in Recovery, so that I can choose while breathing hard.
27. As a rider, I want a visible countdown on Recovery choices that ends 30 seconds before the next Challenge, so that I'm settled before the effort starts.
28. As a rider, I want the game to auto-pick the most-picked option when I don't choose, so that not choosing never costs me much.
29. As a rider, I want a cool-down after the final Challenge, so that the Ride ends properly.
30. As a rider, I want my Endurance Ride split into steady zone 2 Challenges with occasional in-zone Drills, so that long rides stay interactive without leaving the zone. Speed there comes from watts and slope, as in every Region ([ADR 0006](adr/0006-speed-from-watts-and-slope.md)).
31. As a rider, I want to see elapsed time, time remaining in the current phase, target watts, actual watts and cadence at all times, so that the game never hides the training data.

### Challenges, Compliance and Rewards

32. As a rider, I want a Challenge to count as a Pass when my power tracked the Plan within tolerance and my cadence never collapsed, so that a Pass means I actually did the work.
33. As a rider, I want Upgrades never to loosen Compliance, so that a Pass always reflects real effort.
34. As a rider, I want a Grey Reward when I lose a Challenge, so that a loss still gives me something and I keep riding.
35. As a rider, I want a Cyan Reward for a Pass, so that completing the work is rewarded.
36. As a rider, I want a Magenta Reward for a Pass on a 3+ Streak or a Shortcut win, so that consistency and risk pay off.
37. As a rider, I want a Gold Reward for beating the Boss or a 5+ Streak, so that the best performances feel special.
38. As a rider, I want my Streak shown prominently, so that I'm motivated to keep it alive.
39. As a rider, I want Rewards to include Upgrades, Bones (Run-scoped) and Rep, so that every Challenge feeds both the Run and my long-term progress.

### Run, Map and game content

40. As a rider, I want each Run generated from my Level Type, duration and Depth, so that every Ride is a fresh roguelike experience.
41. As a rider, I want the Map to branch between Nodes, so that I make meaningful choices about my Run.
42. As a rider, I want branches to change which Rival I race, the Reward type and Events, but never the Plan, so that my choices shape the game while my training stays fixed.
43. As a rider, I want Rivals with distinct quirks, so that Challenges feel different from each other.
44. As a rider, I want the final Challenge to be a named Region Boss with signature mechanics, so that each Run builds to a climax.
45. As a rider, I want Bosses to get tougher at deeper Depths, so that progress feels earned.
46. As a rider, I want to spend Bones at Shop Nodes on Upgrades, so that I can shape my build during the Run.
47. As a rider, I want Upgrades that affect Shortcut ground, Rival slowdowns, Reward multipliers and Streak protection, so that I can build a strategy.
48. As a rider, I want Upgrades to reset at the end of each Run, so that every Run starts fresh, roguelike-style.
49. As a rider, I want opt-in "risk" Upgrades that raise my targets for bigger Rewards, so that I can choose to push harder on good days.
50. As a rider, I want Events resolved during Recovery, so that the Run has surprises without interrupting efforts.

### Progression

51. As a rider, I want each Level Type to be its own Region, so that my Endurance, Threshold and VO2 Max progress are tracked separately.
52. As a rider, I want to go one Depth deeper in a Region when I beat its Boss, so that I have a clear goal for each Ride.
53. As a rider, I want deeper Depths to bring longer or harder Plans, so that the game delivers real progressive overload.
54. As a rider, I want to retry a lost Boss on my next Ride at the same Depth, so that a bad day doesn't set me back.
55. As a rider, I want each Club Rank to offer me a choice of new signature moves, Bikes or Accessories, so that I have long-term goals across Runs.
56. As a rider, I want new signature moves to come with different perks, so that unlocking them changes how I play, and every Dog from the start, so that I can ride as my own.
57. As a rider, I want Rig stats to change only my Races, never a Ride's Plan or Compliance, so that better gear never means less work.
58. As a rider, I want a Region screen showing my Depth and the next Boss, so that I see where I'm headed.
59. As a rider, I want a Ride history showing past Rides, Passes and Rewards, so that I can see my training consistency.

### Ramp Test

60. As a rider, I want the Ramp Test to be a race against a Pacer Dog, so that even testing feels like part of the game.
61. As a rider, I want the ramp to increase in fixed steps until I can't hold on, so that the test follows a known protocol.
62. As a rider, I want my FTP calculated from the Ramp Test result, so that I don't have to do the math.
63. As a rider, I want a new FTP to rescale every future Plan automatically, so that my training stays at the right intensity.
64. As a rider, I want to accept or reject the new FTP before it's saved, so that a bad test doesn't wreck my targets.

### Interruptions and ending

65. As a rider, I want the Ride to pause automatically if the trainer disconnects, so that I don't lose progress to a Bluetooth drop.
66. As a rider, I want the app to reconnect automatically and let me resume, so that a disconnect is a minor hiccup.
67. As a rider, I want an interrupted Challenge judged only on the time I actually rode, so that a disconnect doesn't cost me a Pass unfairly.
68. As a rider, I want to pause manually and have the Challenge timer freeze, so that I can deal with real life mid-Ride.
69. As a rider, I want to quit a Ride early and still have it saved and exportable, so that the training I did counts.
70. As a rider, I want a Forfeit to keep the Rewards I already earned but give no Depth, so that quitting isn't punished harshly but can't be used to clear a Region.
71. As a rider, I want an end-of-Ride summary showing Passes, Streak, Grades, Bones earned and Depth change, so that I feel the progress I made.

### Export

72. As a rider, I want to export a finished Ride as a FIT file through the share sheet, or as a download in Chrome, so that I can upload it to Strava, Garmin or anywhere else.
73. As a rider, I want the FIT file to contain power, cadence, heart rate and timestamps, so that other platforms analyse it correctly.

### Development

74. As a developer, I want a Simulated Trainer that behaves like an FTMS trainer, so that I can build, test and demo without a bike.
75. As a developer, I want the Simulated Trainer to support scripted riders (perfect, fading, cadence collapse, disconnect), so that I can exercise edge cases on demand.

### Rig, Rep and Club Ranks

76. As a rider, I want to build a Rig from a starting selection of Dogs, Bikes and Accessories, so that the character is mine from the first Ride.
77. As a rider, I want each Bike and Accessory to carry stats with a clear strength and weakness, so that building a Rig is a real choice.
78. As a rider, I want every Ride to earn Rep, more for Passes, Streaks and Boss wins, so that riding always moves me forward.
79. As a rider, I want a Chain kept by a weekly goal I set myself, so that I'm rewarded for consistency without being pushed to overtrain.
80. As a rider, I want each Club Rank to let me pick 1 of 3 new items, with unpicked items coming back later, so that I'm never punished for a choice.

### GPS Routes

- As a rider, I want to turn a GPX file with elevation into a Route and select it from Home. The importer caps the route at 20 km and lets me select a section of a longer file.
- As a rider, I want to ride the road at its recorded scale, feel the difference between climbs and descents in the simulation, and get a finish time and personal best.
- As a rider, I want advance notice of sharp corners and a clear Speed Trap result so I can ease off and avoid losing speed or road position in a Spill.

Route Rides use simulated pedal input. The importer runs locally from the repo and requires a Unity rebuild to show newly imported 3D assets. In-app GPX imports and physical trainer braking are out of scope for this release.

## Implementation Decisions

### Stack

- Expo + React Native, TypeScript throughout, targeting iOS and Android phones and desktop Chrome ([ADR 0010](adr/0010-support-desktop-chrome.md)).
- A Unity scene inside the Expo app for the 3D race ([ADR 0003](adr/0003-unity-race-scene-in-expo.md)). React Native draws the data, pads and menus on top.
- A native BLE library for FTMS trainer control and heart rate on phones. Web Bluetooth does the same in Chrome, over HTTPS and through Chrome's own device picker.
- On-device persistence only; no accounts or backend in v1. In Chrome, saves live in that browser at that address, and the rider can back them up to a file.

### Modules

Core logic modules are pure TypeScript with no React, Unity or BLE dependencies, so they can be tested and reasoned about in isolation.

1. **Plan Builder** (deep, pure). Input: Level Type, duration, Depth, FTP. Output: a Plan, an ordered list of phases (warm-up, Challenge, Recovery, cool-down) each with duration and absolute target watts, plus Drill markers for Endurance. Encodes zone definitions and Depth-based progression. Invariant: deeper Depth never yields an easier Plan for the same Level Type and duration.
2. **Run Generator** (deep, pure, seeded). Input: Plan, Region, Depth, seed, unlocked content. Output: a Map of Nodes: each Challenge gets a Node with branches assigning Rival, Reward type, optional Shop/Event. Invariants: the Map never alters the Plan; the final Node is always the Region Boss; same inputs and seed produce the same Map.
3. **Ride Engine** (deep, state machine). Input: a Plan, a clock, a telemetry stream and rider intents (take Shortcut, pause, quit, Recovery choice). Output: current phase, current ERG target, Challenge sample windows, and Ride events. Owns: Shortcut scheduling and application (random openings, +10% for 20–30 s, capped at ~150% FTP), the rule that the target never drops below the Plan, auto-pause on disconnect, manual pause freezing the Challenge clock, and Forfeit. Time is injected so it runs identically on a fake clock.
4. **Compliance Judge** (pure). Input: power and cadence samples for the ridden portion of a Challenge plus its targets. Output: Pass or loss, plus a Compliance measure. Tolerance and cadence-collapse floor are fixed constants that no Upgrade can modify.
5. **Run Ledger** (pure reducer). Input: Challenge results, Shortcut outcomes, Recovery choices, Shop purchases. Output: Streak, Grade per Reward, Bones balance, Upgrades held, and auto-pick when a Recovery choice times out. Encodes the Grade rules (loss → Grey; Pass → Cyan; Pass on 3+ Streak or Shortcut win → Magenta; Boss win or 5+ Streak → Gold).
6. **Trainer Link** (interface + two implementations). Interface: scan, connect, disconnect, telemetry stream (power, cadence, HR), set target watts, connection state. Implementations: **FTMS BLE** and **Simulated Trainer** (scripted rider profiles, including disconnect).
7. **FTMS Codec** (pure). Parses FTMS Indoor Bike Data and Heart Rate Measurement characteristics into telemetry; encodes Fitness Machine Control Point commands (request control, set target power, start/stop).
8. **Ramp Test Scorer** (pure). Produces the Ramp Test step schedule and computes FTP from the result using a standard ramp protocol (e.g. a fixed fraction of best one-minute power).
9. **Progression Store** (persistence). Holds FTP, Depth per Region, Bones, unlocked Dogs and cosmetics, selected Dog, paired devices and Ride history. Applies Run outcomes atomically at Ride end (Forfeit: Rewards kept, no Depth).
10. **FIT Exporter**. Converts a Ride's sample log into a FIT activity file and hands it to the system share sheet on phones, or downloads it in Chrome.

### UI

- Ride screen (Unity): the street with my Dog and the Rival/Boss/Pacer, training data overlay, full-screen Shortcut target while a Shortcut is open.
- Recovery overlay: up to three large options with countdown; auto-pick on timeout.
- Map preview during warm-up.
- Home / Ride setup (Level Type, duration, Depth, Dog), Region screens, Dog kennel and cosmetics, Ride history, end-of-Ride summary, trainer pairing, FTP onboarding.

### Interactions and rules

- ERG is used outside Challenges. In a Challenge the rider sets the power ([ADR 0004](adr/0004-challenges-do-not-use-erg.md)).
- The Plan is the floor ([ADR 0001](adr/0001-game-never-compromises-the-workout.md)): the game may raise targets (Shortcuts, risk Upgrades) but never lowers them or loosens Compliance.
- Choices happen only in Recovery; Challenges allow at most the Shortcut and Autopilot taps.
- Each Recovery offers three Upgrades to pick one from, free ([ADR 0005](adr/0005-upgrades-and-autopilot.md)).
- Losing a Challenge never ends the Run; quitting the Ride is the only way a Run ends early (Forfeit).
- Bones are spent within a Run (Shops) and discarded at Ride end. Rep is the lifetime measure: it is never spent, and Club Ranks grant Offers of new items. See [Rigs, stats, Rep and Club Ranks](superpowers/specs/2026-12-18-rig-rep-progression-design.md).

## Testing Decisions

A good test catches a plausible bug by asserting observable behavior at a module's public interface (outputs, state changes, effects at real boundaries), not internal structure. Expected values come from the intended rules in this PRD, not from re-running the implementation's math. Time and randomness are injected (fake clock, fixed seed); the logic under test stays real.

**Tested modules and the failures they guard against:**

- **Plan Builder**: targets scale with FTP; phase durations sum to the chosen duration; deeper Depth never produces an easier Plan.
- **Run Generator**: the Map never changes the Plan; the Boss is always the final Node; same seed gives the same Map.
- **Ride Engine** (driven by the Simulated Trainer on a fake clock): Shortcut targets stop at the ~150% FTP cap; the ERG target never drops below the Plan; manual pause freezes the Challenge clock; disconnect auto-pauses and an interrupted Challenge is judged only on ridden time; Forfeit yields no Depth.
- **Compliance Judge**: Pass/loss at the edges of the power tolerance and cadence-collapse floor.
- **Run Ledger**: Grade transitions (Grey/Cyan/Magenta/Gold), Streak reset on loss, auto-pick on Recovery timeout, Bones balance after Shop purchases.
- **Ramp Test Scorer**: FTP computed correctly from a known ramp result.
- **FTMS Codec**: decoding and encoding checked against example byte sequences from the FTMS specification.
- **FIT Exporter**: an exported Ride decodes back to the same samples with a standard FIT decoder.

**Not tested:** Unity race scene rendering, static screens and layout, and Progression Store reads/writes (add tests when schema migrations exist).

**Prior art:** none yet; this is a new codebase. These tests establish the patterns.

## Out of Scope

- PvP (live races or ghost replays).
- Native desktop builds (Mac, Windows).
- Browsers on iPhone and iPad, which have no Web Bluetooth. Chrome on Android has it but is unverified.
- Accounts, cloud sync and any backend.
- Direct Strava/Garmin upload (FIT export only).
- Monetization (paid app, subscription or real-money cosmetics).
- Equivalent-load Plan variants chosen on the Map (Map branches change the game only in v1).
- Automatic FTP estimation from ride history.
- Heart-rate-driven game effects (HR is display-only).
- Resistance/sim mode for Endurance.
- Level Types beyond Endurance, Threshold, VO2 Max and the Ramp Test.

## Further Notes

- Bluetooth: Web Bluetooth works in desktop Chrome, so the game runs there too. iPhone and iPad have no Web Bluetooth in any browser, which is why the phone app stays native.
- The Simulated Trainer is a first-class deliverable, not a test helper: it unblocks UI work, demos and Ride Engine tests without hardware.
- Deferred decisions to revisit before launch: monetization (affects the Bones economy) and PvP shape.
- Balance numbers (Compliance tolerance, Shortcut frequency and ground, Rival quirks, Depth progression curves) are tuning constants expected to change after playtesting; keep them in one place.
