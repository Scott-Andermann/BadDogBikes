# Racer strength and difficulty

Status: approved 2026-12-22, with place Rep raised at higher levels. Changes parts of [the Race mode design](2026-12-18-race-mode-design.md). Bound by ADR 0007 (Speed Traps) and 0008 (Races).

## Intent

NPCs are a little weak for the rider's FTP. Three 4-rider Races at 270 W felt best when the rider's legs were already tired, and fresh legs should get that Race. Simulated at 270 W, NPCs average 74% of the rider's FTP on Sizzle (12 laps), 90% on Summit Speedway (2 laps) and 96–100% on Crit (2 laps).

## Goals

- The rider picks a difficulty and adjusts it over several Races until it feels right.
- NPCs work harder to get back up to speed after a corner.
- Shorter Races are ridden harder.
- A hard move gains something and can become a breakaway.

## Non-goals

Drafting changes (#117 tests it first), two-wide racing (#105), Challenge and Route Rides, new NPCs.

## Anti-goals

- Rubber-banding. Only the rider changes Difficulty, and NPCs pay for every effort from their legs.
- A sprint out of every corner. Only an attacking NPC does that.

## Design

**Difficulty.** A slider in race setup with 10 steps, remembered between Races, starting at 4. Each step changes every NPC's FTP by 2.5%: level 1 is 92.5% of today's, level 4 is today's, level 10 is 115%. All their efforts are shares of that FTP, so pulls, attacks and sprints scale together. The Race summary and ride history show the level raced. Place Rep goes up 10% for each level above 4; levels 1 to 4 and riding Rep are unchanged.

Level 4 means today's base strength. The changes below apply at every level, so level 4 will be harder than today's game, most on short Races.

**Race length.** NPC FTP also rises for short Races, by the estimated duration: +10% up to 8 minutes, +5% at 20 minutes, nothing from 45 minutes, and in proportion between.

**Corners.** After a corner, an NPC rides harder than its current move until it is back up to speed: about 115–125% of its FTP for a few seconds. An attacking, chasing or sprinting NPC sprints out. A tired NPC is capped as it is now.

**Breakaways.** The 30 s on, 30 s off intervals go. An NPC attacks hard for 20–40 s. If that opens a gap, it holds a little above its FTP while its legs allow. Others can bridge and share the work. If no gap opens, it sits back in.

**Changing it in a Race.** Added after the first build, at the rider's request. A − / + control in the race screen's top row, beside pause and quit (`[` and `]` on desktop), changes the level while racing and takes effect at once. It locks once the rider has about a minute left at their average pace, and stays locked. Place Rep follows the lowest level with more than 30 racing seconds at it or below, so switching back and forth can't get around it. The summary and history show that level. The last level chosen is where race setup starts next time. Moving the control to the pause menu is #118.

## Approaches

- **A. Strength by race length only.** Nothing to set, but no way to tune it to the rider.
- **B. A plus a difficulty slider. Chosen by the rider.** One more control in race setup.
- **C. Adapt to the rider's results.** Rejected: it is rubber-banding between Races.

## Left to the builder

- Exact corner and breakaway numbers, tuned in simulation.
- The slider's look, within the design system, without a new native dependency.
- Tests for the level and length math, breakaways and the corner effort. Today's balance and finish-time tests will need new values.
- A sentence in ADR 0008 and glossary entries for Difficulty and Breakaway.

## Found while building

Sizzle is set by its corners more than by NPC watts: in 7 of its 9, the next braking zone starts at the exit. The first aim, NPCs averaging near 90% of the rider's FTP there, is out of reach without changing how they brake. With NPCs racing alone at 270 W, the winning times are:

| Race | Before | Level 4 | Level 10 |
| --- | --- | --- | --- |
| Sizzle, 12 laps | 45:34 | 45:38 | 43:46 |
| Summit Speedway, 2 laps | 12:25 | 11:49 | 11:07 |
| Crit, 2 laps | 7:05 | 6:51 | 6:27 |
