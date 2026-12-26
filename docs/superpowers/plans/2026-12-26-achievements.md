# Achievements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 60 one-time Achievements that pay Rep, pop up during a Ride, and are listed in the Records Hall.

**Architecture:** Every finished Ride, live or saved, becomes one `RideFacts`. A pure function turns the profile's Achievements plus those facts into new unlocks, so live Rides and past Rides share one set of checks. The profile holds the unlocks and totals; one shared pop-up queue lives in `App.tsx`.

**Tech stack:** TypeScript, React Native (`Animated`), Jest, the existing `expo-audio` player. No new dependency.

**Spec:** [2026-12-26-achievements-design.md](../specs/2026-12-26-achievements-design.md)

## Global constraints

- Names, conditions and Rep are exactly the spec's two tables. All 60 pay 20,550 Rep.
- A locked Achievement shows its name and nothing else, also to screen readers.
- A pop-up never shows while the rider approaches or brakes for a corner, or during a pause. It never expires while waiting.
- No Share button. No native change.

## Review focus

- A Ride finishes before past Rides were counted: it must be counted once, with them, later.
- A Ride saved by an older version has no `summary`: it must count what it can and never throw.
- A Time Trial starts before the line, so its first Speed Trap isn't number 0: Turn One Hero must still work.
- A Race on a flat course ends with rivals still riding, whose times are null: winning margins must not come out as 0.
- A save is reset: old Rides must not unlock everything again.

## Task 1: The list and its checks

**Files:** create `src/app/achievements.ts`, `src/app/achievements.test.ts`; modify `src/app/rideResults.ts`, `src/app/profile.ts` (`RaceResult.traps?: TrapResult[]`).

**Produces:**
- `achievements: readonly Achievement[]` with `{ id, name, how, rep, live?, check }`; `achievement(id)`; `isAchievementId(id)`
- `type Tally`, `type Achievements = { unlocked: { id; atMs }[]; tally: Tally; fromPast: number }`, `freshAchievements()`
- `type RideFacts`, `trainingFacts`, `raceFacts`, `routeFacts`, `rampFacts`, `entryFacts(entry)`
- `count(achievements, facts): { achievements; earned: AchievementId[] }`
- `liveAchievements(traps, course): AchievementId[]`

- [x] Write failing tests for: each corner Achievement; a first corner on a Time Trial; trainer-only against pads; totals crossing their marks once; margins with null rival times; Second Breakfast; no repeats.
- [x] Implement until they pass.

## Task 2: Paying, saving and past Rides

**Files:** create `src/app/achievementRewards.ts` and its test; modify `src/app/profile.ts`, `src/progression/rep.ts` (`achievementRep?`), `src/app/backupSchema.ts`, `App.tsx`.

**Produces:**
- `Profile.achievements: Achievements | null`, null until past Rides are counted; `Earnings.achievements?: AchievementId[]`
- `rewardAchievements<E extends Earnings>(profile, report: E, facts): { profile; report: E }`
- `countPastRides(profile, rides): Profile`

- [x] Write failing tests for: Rep, total, Rank and Offers all include the bonus; a null `achievements` waits; past Rides count once, oldest first, and a reset stays empty; Backups that are old, forged or hold unknown ids.
- [x] Implement, then wire all four finish handlers, launch and restore in `App.tsx`.

## Task 3: The pop-up

**Files:** create `src/app/achievementPopups.ts` and its test, `src/app/AchievementPopup.tsx`, `assets/runtime/trap-sounds/achievement.wav`; modify `scripts/make-trap-sounds.mjs`, `trapSoundPlayer.ts`, `useTrapSounds.ts`, `RaceScreen.tsx`, `RouteRideScreen.tsx`, `App.tsx`.

**Produces:** `createAchievementPopups()` with `start()`, `offer(ids)`, `view(nowMs, blocked): AchievementId | null`.

- [x] Write failing tests for: one at a time; waiting without expiring; coming back after being covered early; never the same one twice in a Ride, so the summary doesn't repeat a live one.
- [x] Implement the queue, the component, the chime and the wiring.

## Task 4: Summary, Records Hall and Home

**Files:** create `src/app/AchievementPanels.tsx`; modify the four summary screens, `repPanels.tsx`, `RecordsHallScreen.tsx`, `HomeScreen.tsx`, `GLOSSARY.md`.

- [x] Build the panels. Static UI, so no unit test.

## Task 5: Verify

- [x] Typecheck, lint, format, unit tests and the Race sweep, side by side.
- [x] Browser journey on the pads at desktop and phone size: crash in the first corner, see the pop-up, then the summary and the Records Hall.
- [x] Add the journey to the verification matrix.
- [x] One review of the whole change.
