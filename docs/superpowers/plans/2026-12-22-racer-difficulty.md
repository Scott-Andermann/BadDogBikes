# Racer Difficulty Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A 1–10 difficulty slider for Races, stronger NPCs in short Races, harder efforts out of corners, breakaways in place of intervals, and more place Rep at higher levels.

**Architecture:** One new pure module holds the strength math; `createRace` applies it once, by scaling each NPC's FTP. Corner and breakaway behavior stay in the Race sim and tactics. The level lives on the Profile and is recorded on the Race and its result.

**Tech Stack:** TypeScript, React Native / Expo, Jest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-racer-difficulty-design.md`

## Global Constraints

- Levels 1–10, default 4. Each step is 2.5% of NPC FTP: 1 = 92.5%, 4 = 100%, 10 = 115%.
- Length boost on NPC FTP: +10% up to 8 min, +5% at 20 min, 0 from 45 min, linear between.
- Place Rep ×(1 + 0.1 × levels above 4). Levels 1–4 are unchanged; riding Rep is unchanged.
- No rubber-banding: nothing about strength changes during a Race, and NPCs pay for every effort from their legs.
- Saved Profiles, ride history and backups from before this change still load.
- `src/racing` stays pure and seeded: the same seed gives the same Race.

## Security requirements

- `restoreProfile` sets `raceDifficulty: clampDifficulty(rest.raceDifficulty)`, so a stored `"7"`, `null` or `4.5` never passes through `...rest`.
- `createRace` clamps `difficulty` before it scales or records it.
- `applyRace` computes Rep from `clampDifficulty(race.difficulty)`, so a missing level never makes Rep `NaN`.
- `backupSchema`: `raceDifficulty: orElse(integer(1, 10), 4)` on the Profile and `difficulty: optional(integer(1, 10))` on a Race result.
- Scale NPC profiles only, never `road.ftp`: nothing about the level reaches the trainer.

## Review Focus

- A backup or saved Profile with no level, or `0`, `11`, `4.5` or `"7"`: the Profile loads at 4 or a level in range; a backup with a bad type is rejected.
- A ride history entry from before this change: the row and summary show no level.
- A very short or very long Race (seconds, or hours): the boost stays between 0 and 10%.
- Two corners close together: an NPC never adds the corner effort while braking for the next one.
- A tired NPC: the corner effort and breakaway never lift it above the tired cap.

---

### Task 1: Strength math and applying it

**Files:** Create `src/racing/difficulty.ts`, `src/racing/difficulty.test.ts`. Modify `src/racing/raceSim.ts`, `src/racing/riders.ts`, `src/racing/fieldSize.test.ts`.

**Interfaces — Produces:**
- `difficultyTuning = { least: 1, most: 10, initial: 4, step: 0.025 }`
- `clampDifficulty(level: unknown): number` — rounds a finite number into 1–10, else 4.
- `lengthBoost(minutes: number): number` — 0 to 0.1.
- `npcStrength(level: number, minutes: number): number` — `(1 + step * (level - 4)) * (1 + lengthBoost(minutes))`.
- `createRace(raceMeters, seed, traits?, fieldSize?, difficulty?, minutes?)`; `minutes` defaults to `raceMeters / 14 / 60`.
- `createRouteRace(layout, laps, rider, seed, trainer?, traits?, fieldSize?, easeOff?, difficulty?)`; minutes from `laps * lapSeconds(...) / 60`.
- `RaceState.difficulty: number`.

- [ ] Failing tests: `npcStrength(4, 45) === 1`, `(1, 45) ≈ 0.925`, `(10, 45) ≈ 1.15`; `lengthBoost` of 3, 8, 14, 20, 45, 600 is 0.1, 0.1, 0.075, 0.05, 0, 0; `clampDifficulty` of `0, 11, 4.4, '7', undefined, NaN` is `1, 10, 4, 4, 4, 4`; `createRace(…, 10, 45)` gives every NPC `profile.ftp` 1.15× the named rival's; a Route Race takes its minutes from the Route, not its meters.
- [ ] Run `npx jest src/racing` and see them fail.
- [ ] Implement. `rideRace` in `riders.ts` takes `minutes = 45`, so balance tests run at base strength.
- [ ] Update the finish times in `fieldSize.test.ts`, run `npx jest src/racing`, see it pass, commit.

### Task 2: Harder effort out of corners

**Files:** Modify `src/racing/tactics.ts`, `src/racing/raceSim.ts` (`stepOnRoad`). Test `src/racing/routeRace.test.ts`.

**Interfaces — Produces:** `tactics.cornerKick = 1.2`, `tactics.cornerSprint = 1.5` (shares of the NPC's FTP), `tactics.cornerRun = 60` (meters), `tactics.upToSpeed = 0.97`.

Rule: past the last corner's exit, no more than `cornerRun` meters past it, not braking or in a Spill, and slower than `upToSpeed` × the steady speed of its current effort: effort is at least `cornerKick × ftp`, or `cornerSprint × ftp` when `isHard(move.kind)`. A tired NPC is capped at `tiredCap × ftp`.

- [ ] Failing tests on a flat Route with one trap: an NPC in `sit` just out of the corner and slow rides ≥ 1.19× its FTP; the same NPC back at speed does not; one in `attack` rides ≥ 1.49×; a tired one ≤ 0.88×; one braking for a second trap right after does not push.
- [ ] See them fail, implement, see them pass, commit.

### Task 3: Breakaways in place of intervals

**Files:** Modify `src/racing/tactics.ts`, `src/racing/raceSim.ts`. Test `src/racing/tactics.test.ts` (create).

**Interfaces — Produces:**
- `MoveKind` drops `'intervals'`, adds `'break'`. `tactics.intervalSeconds` goes.
- `View` gains `clear: boolean` (its group heads the Race with someone left behind) and `company: boolean` (someone else in the group is in `break`). A group is riders whose gaps are each at most `drafting.reach`.
- `tactics.breakEffort = 1.08`, `tactics.breakLegs = 0.15`.

Rules: an attack lasts its whole 20–40 s unless the NPC tires. Then, if `clear` and legs > `breakLegs`, it moves to `break`. An NPC with `clear && company` joins. In a break, a rider on the front with a companion on its wheel swaps off after its style's `turn` seconds. The break ends when the group is caught, the legs fall to `breakLegs`, or the sprint starts.

- [ ] Failing tests on `chooseMove`: attack over and clear → `break`; attack over and not clear → not `break` or `attack`; clear with company → `break`; low legs → not `break`; long turn with a wheel behind → `swap`. One on `stepRace`: an NPC that attacks alone off the front is still ahead 60 s later and riding ≥ 1.0× its FTP.
- [ ] See them fail, implement, see them pass, run `npx jest src/racing`, commit.

### Task 4: Save the level and pay for it

**Files:** Modify `src/app/profile.ts`, `src/app/backupSchema.ts`, `src/app/rideResults.ts`, `src/progression/tuning.ts`. Test `src/app/profile.test.ts`, `src/app/backup.test.ts`.

**Interfaces — Produces:** `Profile.raceDifficulty: number`; `RaceResult.difficulty?: number`; `tuning.raceRepPerDifficultyStep = 0.1`.

- [ ] Failing tests: for the 25-minute second-place Race, `raceRep` is 286 at no level, 1 and 4, `Math.round` of ×1.2 at 6, ×1.6 at 10, and riding Rep is 50 at every level; `restoreProfile` gives 4 with no level and 10 for 99; a backup keeps level 7 on the Profile and on a history Race, loads without one, and rejects `"7"`.
- [ ] See them fail, implement, see them pass, commit.

### Task 5: Slider, summary, history and docs

**Files:** Create `src/app/DifficultySlider.tsx`. Modify `src/app/RaceSetup.tsx`, `src/app/RideSetupScreen.tsx`, `App.tsx`, `src/app/RaceScreen.tsx`, `src/app/RaceSummaryScreen.tsx`, `src/app/rideHistoryRow.ts`, `docs/adr/0008-a-race-has-no-plan.md`, `GLOSSARY.md`. Test `src/app/rideHistoryRow.test.ts`.

**Interfaces:** `DifficultySlider({ value: number, onChange: (level: number) => void })` — ten segments that take a tap or a drag, between the existing `Step` − and + buttons. `RaceSetup` gets `difficulty` and `onDifficulty`; `RideSetupScreen` gets `onDifficulty`.

- [ ] Failing test: a Race row with level 6 reads `2nd of 4 · Difficulty 6`; one without reads `2nd of 4`.
- [ ] See it fail, implement, see it pass. The slider and summary line are static UI and get no test.
- [ ] Run `npm run typecheck && npm run lint && npm run format:check && npm test -- --ci`, commit.

### Task 6: Tune and check

- [ ] Simulate Sizzle 12, Summit 2 and Crit 2 at 270 W before and after, at levels 1, 4, 7 and 10. Higher levels must finish faster. Tune `cornerKick` and `breakEffort` only within the spec's ranges.
- [ ] Drive race setup in the web build: move the slider, start a Race, reload and see the level kept.
