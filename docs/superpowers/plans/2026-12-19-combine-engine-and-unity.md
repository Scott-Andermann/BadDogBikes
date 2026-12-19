# Combine the Ride Engine and the Unity App: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Load `write-good-tests` before touching tests; it overrides test-first for static UI.

**Goal:** One app on `master`: the Unity race, Rigs and Rep, ridden through the tested Ride Engine and Trainer Link.

**Architecture:** Task 1 merges the two histories and ships as its own PR, so every branch shares one base again. Tasks 2–9 ship as a second PR: the engine in `src/core` owns phases, time, pause, samples and Pass; `src/game/challengeSim.ts` owns only the race; a new pure `src/game/rideSession.ts` joins them, and `RideScreen` only draws it. The held-down demo pads become a Trainer Link, so a Bluetooth trainer (#8) can replace them without touching the Ride.

**Tech Stack:** Expo 58, React Native 0.88, TypeScript 6, Jest 30 with jest-expo, Unity 6 (no Unity code changes).

**Spec:** `docs/PRD.md` and ADRs 0001, 0003, 0004, 0005, 0006 on this branch, plus the Decisions below. Issue: #42.

## Decisions

The two lines disagree in these places. Scott approves them by approving this plan.

| # | Topic | Decision | Why |
| --- | --- | --- | --- |
| 1 | Pass rule | Unity's: at or above 90% of the Plan for 80% of the Challenge, no upper limit. Cadence under 60 rpm counts as time off target, not an instant loss. | ADR 0004, and it is the version that has been played |
| 2 | Ride length and watts | `master`'s Plan Builder: Endurance 45/60/90/120 min, Threshold and VO2 Max 30/45/60/75 min. Replaces Short/Standard/Long. | Matches the PRD; tested so Depth never gets easier |
| 3 | Boss difficulty | Faster Rival, same watts as the other Challenges. Unity's extra Boss watts are dropped. | Follows from 2 |
| 4 | Trainer mode in a Challenge | Slope simulation. Autopilot switches to ERG at 50% of the Plan for its 10 s. | Gives Shortcut hills real resistance; #16 tests it on hardware |
| 5 | Saved progress | Unity's `Profile`. `master`'s Bones-across-runs progression and store are deleted. | Rep and Club Ranks replaced it; Ride history returns with #12 |
| 6 | Recovery | "Ready" confirms the Upgrade but no longer skips the rest of Recovery. | The Plan is fixed |
| 7 | Demo | A "Short demo Ride" switch, on by default until #8, keeps today's 60 s Challenges. | Nobody should hold a pad for 45 minutes |

## Global Constraints

- The Plan is the floor. Only Autopilot goes below it: 10 s, at most two uses per Challenge (ADR 0001, 0005).
- Speed comes from watts and slope, never cadence (ADR 0006).
- Shortcut target +10% for 20–30 s, capped at 150% FTP.
- `src/core` stays pure: no React, Expo, or imports from outside `src/core`. `src/game/rideSession.ts` and `src/game/padTrainer.ts` import no React or Expo either.
- Follow `GLOSSARY.md`. Say Shortcut, never Surge.
- Old saves still load. `Profile` does not change shape.
- Every task ends with `npm run typecheck && npm run lint && npm run format:check && npm test` passing.
- iOS verification only; Android is out of scope.

**Not in this plan:** Bluetooth (#8, #16), driving the Ramp Test from a real trainer (with #8), Ride history (#12), the Map (#10), Shops (#13), GPS Routes (`feat/gps-routes`). `src/core/run-generator.ts` and `src/core/run-ledger.ts` stay in the repo unused; #10 and #13 build on them.

## Review Focus

1. **The phone locks or the app goes to the background mid-Ride:** the Ride pauses; time away never counts as ridden. (Task 8)
2. **The trainer stays connected but stops sending:** after 3 s the Dog slows as if at 0 W, and a Challenge with no data is unscored, not lost. (Task 7)
3. **Pausing during a Shortcut or Autopilot:** both freeze and continue with the time they had left. (Task 7)
4. **Full-length Challenges:** the race is as close over 10 minutes as over 60 seconds; the Rival does not vanish in the distance. (Task 4)
5. **A 120-minute Ride:** each tick stays cheap; finished Challenges are not re-sorted ten times a second. (Task 2)

## File Structure

| File | Responsibility |
| --- | --- |
| `src/core/trainer-link.ts` | Trainer interface, now with `TrainerControl` |
| `src/core/ride-engine.ts` | Phases, time, pause, disconnect, Forfeit, samples. Loses Surges. |
| `src/core/compliance.ts` | The only judge of a Pass |
| `src/core/trainer-simulator.ts` | Scripted riders, now told what the rider sees |
| `src/game/challengeSim.ts` | The race: distances, Shortcuts, Autopilot. Takes measured watts. |
| `src/game/padRider.ts` (new) | The demo rider's legs, moved out of `challengeSim` |
| `src/game/padTrainer.ts` (new) | A Trainer Link driven by the PEDAL and PUSH pads |
| `src/app/ridePlan.ts` | Builds a Ride: Plan, Rivals, demo timing |
| `src/game/rideSession.ts` (new) | Joins engine, race, track and ledger |
| `src/app/RideScreen.tsx` | Draws the session and forwards taps |

---

# PR 1: one history

### Task 1: Merge `master` into the Unity line

A trial merge of `e95f2fc` and `2893680` on 2026-12-19 had 8 conflicts. With the resolutions below, 303 of 304 tests passed; every failure seen has a step here.

**Files:**
- Conflicts: `.gitignore`, `App.tsx`, `app.json`, `package.json`, `package-lock.json`, `tsconfig.json`, `src/design/art.ts`, `src/design/theme.ts`
- Delete: `src/ui/simulated-ride.tsx`, `src/ui/trainer-preview.tsx`, `src/ui/trainer-preview.test.tsx`, `src/ui/depth-progression.test.tsx`, `src/core/simulated-ride.ts`, `src/core/simulated-ride.test.ts`, `src/core/progression.ts`, `src/core/progression.test.ts`, `src/persistence/`, `src/core/ramp-test.ts`, `src/core/ramp-test.test.ts`
- Modify: `.prettierignore`, `src/kennel/rigArt.test.ts`, `src/progression/progression.test.ts`, `src/app/RampTestScreen.tsx`, `src/race/layouts.test.ts`, and every test importing `vitest`

**Interfaces:**
- Produces: a base where Jest runs both lines' tests. Test files use Jest globals with no import.

- [ ] **Step 1: Start the branch**

In a new worktree: `git fetch && git switch -c feat/combine-engine-and-unity origin/feat/more-dogs-and-hats`, then `git merge --no-commit --no-ff origin/master`.

- [ ] **Step 2: Resolve the conflicts**

| File | Resolution |
| --- | --- |
| `App.tsx`, `src/design/art.ts`, `src/design/theme.ts` | Unity's |
| `.gitignore` | Unity's, plus `/.expo-shared/`, `/web-build/`, `/build/`, `/evidence/` |
| `app.json` | Unity's, plus `version` `0.1.0`, `scheme` `baddogbikes` and plugin `expo-sharing` |
| `tsconfig.json` | `master`'s |
| `package.json` | All dependencies and scripts from both; `test` is `jest`; remove `vitest` |
| `package-lock.json` | Unity's, then `npm install` |

- [ ] **Step 3: Delete the files listed above.** Unity's `Profile`, screens and `src/game/rampTest.ts` (same numbers: 100 W + 20 W a minute, 85%, 10 s, 75%) replace them.

- [ ] **Step 4: Move Unity's tests to Jest**

- Remove each `import … from 'vitest'` line (10 files; none use `vi`).
- Jest's `expect` takes one argument. Drop the second in `progression.test.ts:164` and `rigArt.test.ts:18`; instead collect the failing ids and expect `[]`, so a failure still names the item.
- `rigArt.test.ts` uses Vite-only `?raw` and `import.meta.glob`. Read the two sources and list `Resources/Riders` with `node:fs`, using paths from `__dirname`. Replace the `vite/client` reference with `/// <reference types="node" />`.

- [ ] **Step 5: Make lint and format pass**

- Remove the unused `layout` in `RampTestScreen.tsx:19` and the unused `slopes` in `layouts.test.ts:17`.
- Add `App.tsx`, `unity/`, `public/` and `src/{app,design,game,kennel,progression,race}/` (one line each) to `.prettierignore`. Formatting them now would conflict with the four worktrees still in use; format them once those land. Run Prettier on `app.json`.

- [ ] **Step 6: Run all checks**

Run: `npm ci && npm run typecheck && npm run lint && npm run format:check && npm test`
Expected: all pass.

- [ ] **Step 7: Commit the merge, then bring in PR #36**

Commit, then `git merge origin/t3/erg-trace-analysis`. It was merged into another branch after that branch had already reached `master`, so `master` never got it. Run the checks again.

- [ ] **Step 8: Check the app**

With a WebGL build in `public/unity/` (`docs/unity-build.md`), run `npx expo start --web`: enter an FTP, ride a Short Threshold Ride to the summary, reload, and see the Rep kept. Then build and launch the iOS app with the project's `verify-project` skill.

- [ ] **Step 9: Open PR 1 against `master`**

Say in the PR that pause, disconnect handling and the Export FIT button are missing from the screens until PR 2. Use a merge commit, not a squash, so the other branches can merge `master` cleanly. After it lands, each open Unity branch merges `master` and removes its own `vitest` imports.

---

# PR 2: one Ride

Branch from `master` after PR 1 lands.

### Task 2: Engine without Surges, with trainer modes

**Files:**
- Modify: `src/core/trainer-link.ts`, `src/core/ride-engine.ts`, `src/core/trainer-simulator.ts`
- Test: `src/core/ride-engine.test.ts`, `src/core/trainer-simulator.test.ts`

**Interfaces:**
- Produces, in `trainer-link.ts`:

```ts
export type TrainerControl =
  | Readonly<{ kind: 'erg'; watts: number }>
  /** Rise over run, −0.15 to 0.15. */
  | Readonly<{ kind: 'slope'; slope: number }>
// TrainerLink: setControl(control: TrainerControl): void   (replaces setTargetWatts)

/** What the rider sees. A real rider reads the screen; simulated ones are told. */
export type RiderCue = Readonly<{ targetWatts: number; planWatts: number }>
export interface SimulatedLink extends TrainerLink { cue(cue: RiderCue): void }
```

- `startRide(plan, trainer, clock, onFinish?)` keeps its signature and returns `getSnapshot`, `pause`, `resume`, `forfeit`, and new `setChallengeControl(control: TrainerControl): boolean`, which returns `false` outside a riding Challenge. `surge` and all Surge fields are gone.
- `RideSnapshot` gains `currentChallenge: ChallengeWindow | null`. `ChallengeWindow` is `{ phaseIndex, challengeStartMs, riddenMs, completed, samples }`; samples no longer carry `targetWatts`.
- `createSimulatedTrainer(clock, profile): SimulatedLink`. In `slope` mode its riders aim for the cue's `targetWatts`; in `erg` mode, for the ERG watts.

- [ ] **Step 1: Change the tests first.** Delete the Surge tests. Then:
  - Plan run: expect `setControl` calls `[{erg,110}, {slope,0}, {erg,100}, {slope,0}, {erg,90}]` for Threshold, 30 min, FTP 200.
  - `setChallengeControl({ kind: 'erg', watts: 95 })` in a Challenge returns `true` and is sent; in warm-up and while paused it returns `false` and sends nothing; the next Recovery still sends its own ERG watts.
  - `currentChallenge` holds the samples so far in a Challenge, and is `null` in Recovery.
  - Simulator: in slope mode with cue 200/200, `perfect` reports 200 W; after `setControl({erg,100})` it reports 100 W.
- [ ] **Step 2: Run** `npx jest src/core/ride-engine.test.ts src/core/trainer-simulator.test.ts`. Expected: FAIL on `setControl`.
- [ ] **Step 3: Implement.** Reject non-finite or negative watts and non-finite slopes with `RangeError`; clamp slope to ±0.15. Sort a finished Challenge's samples once, and again only if a late sample joins it.
- [ ] **Step 4: Run the same tests.** Expected: PASS. The kept tests (delayed samples, pause, disconnect, Forfeit) must pass with only `setTargetWatts`/`targetWatts` edits.
- [ ] **Step 5: Commit** `Drop Surges from the Ride Engine and let the trainer simulate slopes`

### Task 3: One Pass rule

**Files:**
- Modify: `src/core/compliance.ts`, `src/game/ledger.ts`
- Test: `src/core/compliance.test.ts`, `src/game/game.test.ts`

**Interfaces:**

```ts
export const complianceRules = { tolerance: 0.1, passShare: 0.8, cadenceFloorRpm: 60, settleMs: 2000 } as const
export function judgeCompliance(input: {
  samples: readonly { timestampMs: number; powerWatts: number; cadenceRpm: number }[]
  floorWatts: number
  /** Not judged: start inclusive, end exclusive. */
  excluded: readonly { startMs: number; endMs: number }[]
}): ComplianceResult   // unchanged type: pass | loss | unscored
```

- `ledger.ts`: `Outcome` is unchanged. `resolveChallenge` is simply not called for an unscored Challenge, so it adds no record and leaves the Streak alone.

- [ ] **Step 1: Rewrite the tests** for floor 200 W:
  - 16 of 20 samples on target passes; 15 of 20 loses.
  - 180 W is on target; 179.9 W is not; 400 W is.
  - One sample at 59 rpm in 20 still passes; 5 in 20 loses. 60 rpm is on target.
  - Samples inside an excluded window count neither way; one exactly at its end counts.
  - No samples, or only excluded ones, is `unscored` with `compliance: null`.
- [ ] **Step 2: Run** `npx jest src/core/compliance.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, removing the Surge parameter and the ±5% band.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `Judge a Pass by the Plan as a floor`

### Task 4: The race takes measured watts and works at any length

**Files:**
- Modify: `src/game/challengeSim.ts`, `src/race/trackProgress.ts`
- Create: `src/game/padRider.ts`
- Test: `src/game/game.test.ts`, `src/game/upgrades.test.ts`, `src/race/trackProgress.test.ts`

**Interfaces:**

```ts
// challengeSim.ts
export function stepChallenge(s: ChallengeState, dt: number, input: { watts: number; cadence: number; slope?: number }): ChallengeState
export function finishChallenge(s: ChallengeState, passed: boolean): { passed; dogAhead; raceWon; comeback; tookShortcut; shortcutsTaken }
// ChallengeState: adds groundSpeed (speed after slope); loses legs, compliantTime, restTime.
// Removed: compliance(), scheduleShortcuts(), sim.tolerance, sim.cadenceFloor, sim.passCompliance, and the rider constants.
// sim.raceSeconds = 60

// padRider.ts
export type PadRider = { watts: number; cadence: number; legs: number; t: number }
export const createPadRider: (watts: number) => PadRider
export function stepPadRider(r: PadRider, dt: number, input: { pedaling: boolean; push: boolean; targetWatts: number; planWatts: number; ftp: number }): PadRider

// trackProgress.ts: challengeSpeed is removed; callers pass state.groundSpeed to advanceTrack.
```

**Why race length matters:** gaps grow with time, so a 3% faster Rival leads by 1.8 units after 60 s but 18 after 10 minutes, while a Shortcut still gains about 3. Shortcuts would stop mattering. Every Challenge therefore becomes 60 race units long: multiply speed from watts, draft and the Rival by `sim.raceSeconds / durationS`, and leave Shortcut gains in real seconds.

- [ ] **Step 1: Move the simulated legs** (response, wobble, push and fatigue) unchanged into `padRider.ts`. In the tests, add one shared helper, `src/game/testRide.ts`, that steps a `PadRider` and then `stepChallenge`, and use it in all three files. Expected values must not change.
- [ ] **Step 2: Move the Pass checks out.** Delete the `passed` and `compliance()` assertions that Task 3 now covers, and pass `passed` in explicitly elsewhere. Keep "ahead without a Pass is not a race win".
- [ ] **Step 3: Add the failing length test**

```ts
it.each([60, 510])('a Rival 3%% faster leads by 1.8 units after a %i s Challenge at the Plan', (durationS) => {
  // watts = planWatts, cadence 90, no Shortcuts, rivalPace 1.03
  expect(end.rivalDist - end.dogDist).toBeCloseTo(1.8, 1)
})
it('a held Shortcut gains the same ground in a 60 s and a 510 s Challenge', () => {
  expect(long.shortcutGain).toBeCloseTo(short.shortcutGain, 1)
})
```

- [ ] **Step 4: Run** `npx jest src/game src/race`. Expected: only the 510 s cases FAIL.
- [ ] **Step 5: Implement the scaling.** At 60 s the factor is 1, so every older test keeps its values. `groundSpeed` is not scaled: it drives how fast the road moves.
- [ ] **Step 6: Run again.** Expected: PASS.
- [ ] **Step 7: Commit** `Race on measured watts, with the same stakes at every length`

### Task 5: The pads become a trainer

**Files:**
- Create: `src/game/padTrainer.ts`
- Test: `src/game/padTrainer.test.ts`

**Interfaces:**
- Consumes: `SimulatedLink`, `TrainerClock` (Task 2); `stepPadRider` (Task 4).
- Produces: `createPadTrainer(clock: TrainerClock, ftp: number): SimulatedLink & { setPads(pads: { pedaling: boolean; push: boolean }): void; legs(): number }`

Behavior: telemetry every 250 ms. In `slope` mode the watts come from the pads and the cue. In `erg` mode it reports the ERG watts at 85 rpm without touching the pads, and the legs recover.

- [ ] **Step 1: Write the failing tests:** in slope mode with cue 200/200, holding PEDAL for 10 s gives 190–210 W and holding nothing gives under 80 W; in ERG at 100 W with no pads it reports 100 W; `legs()` falls while pushing and rises in ERG; `disconnect()` stops telemetry.
- [ ] **Step 2: Run** `npx jest src/game/padTrainer.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement**, then run again. Expected: PASS.
- [ ] **Step 4: Commit** `Turn the demo pads into a Trainer Link`

### Task 6: Build Rides from the real Plan

**Files:**
- Modify: `src/app/ridePlan.ts`
- Test: `src/app/ridePlan.test.ts` (new)

**Interfaces:**
- Consumes: `buildPlan` and `Plan` from `src/core/plan.ts`.
- Produces:

```ts
export const rideDurations: Record<RideType, readonly number[]>  // values in Decision 2
export type BuiltRide = {
  type: RideType
  depth: number
  /** What is ridden. In a demo its phases are shortened. */
  plan: Plan
  /** The full-length Plan, for minutes and Rep. */
  credited: Plan
  rivals: PlannedRival[]           // one per Challenge; the last is the Boss
  /** Upgrade choice closes this long before the next Challenge. */
  choiceLeadMs: number             // 30_000, or 0 in a demo
}
export type PlannedRival = { name: string; quirk: RivalQuirk; quirkText: string; rivalPace: number; isBoss: boolean; tint: string }
export function buildRide(o: { type: RideType; minutes: number; depth: number; ftp: number; seed: number; demo: boolean }): BuiltRide
export function creditedMinutes(ride: BuiltRide, riddenMs: number): number
```

Demo phases: warm-up 4 s, Challenge 60 s, Recovery 15 s, cool-down 3 s. Rival names, quirks and paces, and Boss `pace` and `pacePerDepth`, stay as they are. Remove `RideLength`, `rideLengths`, `rideMinutes`, `planChallenges`, `pct`, `challenges`, `extraPct`, `challengeMinutes` and `recoveryMinutes`. Keep the `demo` values the Ramp Test uses.

- [ ] **Step 1: Write the failing tests:**
  - Every type and duration builds at FTP 60 and 600 (`ftpLimits`), with one Rival per Challenge and only the last a Boss.
  - Threshold, 30 min, FTP 200, Depth 1: both Challenges target 190 W.
  - A demo has the same watts and Challenge count as the full Ride, with the demo phase times.
  - `creditedMinutes` for that demo is 0 at the start, 6 after its 4 s warm-up, 14.5 after its first Challenge and 30 at the end; for a full Ride it is `riddenMs / 60_000`.
- [ ] **Step 2: Run** `npx jest src/app/ridePlan.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run again. Expected: PASS. `RideScreen` and `HomeScreen` stop type-checking here; commit together with Task 8 if your workflow needs every commit green.

### Task 7: The Ride session

**Files:**
- Create: `src/game/rideSession.ts`
- Modify: `src/app/profile.ts` (`RideResult` only)
- Test: `src/game/rideSession.test.ts`

**Interfaces:**
- Consumes: everything above, plus `trackProgress`, `ledger`, `upgrades`, `rigEffects`.
- Produces:

```ts
export function createRideSession(o: {
  ride: BuiltRide; rig: Rig; ftp: number
  trainer: TrainerLink & Partial<Pick<SimulatedLink, 'cue'>>   // already connected
  clock: TrainerClock
  random: () => number
  startedAtMs: number
}): {
  /** Call about every 100 ms. Reads time from the clock. */
  tick(): void
  view(): RideView
  takeShortcut(): void; startAutopilot(): void
  chooseUpgrade(index: number): void; redraw(): void; confirmUpgrade(): void
  pause(): void; resume(): void; forfeit(): void
}
export type RideView = {
  status: RideSnapshot['status']; connected: boolean
  phase: { kind: PlanPhase['kind']; remainingMs: number } | null
  /** Challenge being ridden, or the next one. */
  challengeIndex: number
  targetWatts: number | null
  telemetry: TrainerTelemetry | null
  race: ChallengeState | null
  compliance: ComplianceResult | null
  recovery: { offer: UpgradeId[]; preview?: UpgradeId; choice: UpgradeId | null; closesInMs: number } | null
  /** The latest finished Challenge had no data to judge. */
  lastUnscored: boolean
  ledger: Ledger; track: TrackState; minutes: number
  result: RideResult | null
}
// RideResult gains: startedAtMs: number; samples: readonly TrainerTelemetry[]  (never saved in Profile)
```

Rules to move from `RideScreen`, unchanged: Shortcut budget, Dog perks, `offerShortcut`, Upgrade offers and 5 s auto-confirm, cruise speed 0.75 outside Challenges, luck roll. If the rider confirms nothing, the pick is `choice ?? preview ?? offer[0]`. New rules:

- Step the race by *ridden* time since the last tick, in slices of at most 100 ms.
- Use the latest sample; once it is more than 3 s old, use 0 W and 0 rpm.
- Judge with `floorWatts` = the race's `planWatts` (so Heavy Collar counts) and exclude the first 2 s of the Challenge and each Autopilot use plus 2 s after it. An Autopilot cut short by a Shortcut ends there.
- On Autopilot send ERG at half of `planWatts`. Otherwise send the Dog's slope, only when it changes by 0.005 or more.
- Keep at most one sample per second for `samples`.

- [ ] **Step 1: Write the failing tests** with `createSimulatedClock`, the simulated riders and `random: () => 0.99`:
  - Demo Threshold, 30 min, `perfect` rider: completes with 2 passed records, 30 minutes, the second a Boss.
  - `fading` rider on a full 30 min Ride: both Challenges lost, Streak 0.
  - Pausing 5 s into a Shortcut for 60 s: `race.active.until - race.t` and both distances are unchanged; same check for Autopilot.
  - `disconnect-reconnect`: pauses by itself, stays paused after reconnecting, continues on `resume()`.
  - Autopilot sends `{erg, half the Plan}` then a slope again, and the Challenge still passes.
  - Connected but silent trainer: after 3 s `race.groundSpeed` heads to 0; a fully silent Challenge adds no record, sets `lastUnscored`, and keeps the Streak.
  - Full Ride Recovery: the choice closes with 30 s left and takes `offer[0]`; the next Challenge starts on time.
  - Forfeit in Challenge 2: `forfeited` is true, one record, and samples include the part ridden; a second `forfeit()` changes nothing.
- [ ] **Step 2: Run** `npx jest src/game/rideSession.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement**, then run again. Expected: PASS.
- [ ] **Step 4: Commit** `Run Rides through the engine, race and ledger together`

### Task 8: Screens

**Files:**
- Modify: `src/app/RideScreen.tsx`, `src/app/HomeScreen.tsx`, `src/app/RideHud.tsx`, `App.tsx`, `package.json`

**Interfaces:**
- Consumes: `createRideSession`, `buildRide`, `createPadTrainer`, `createSimulatedTrainer`, `createSimulatedClock`, `driveRideClock(clock, 1, onTick)`.
- `RideScreen` props become `{ profile, ride: BuiltRide, rider: 'pads' | SimulatedTrainerProfile, onFinish }`. `HomeScreen.onStart(type, minutes, { demo, rider })`.

- [ ] **Step 1: RideScreen.** Replace its phase machine and interval with a session in a ref. It keeps the layout, keyboard controls and Unity messages (`frameFor`, `rigMessage`). Hide the pads unless `rider` is `'pads'`. The warm-up list shows watts instead of % FTP. After an unscored Challenge, Recovery says "No power data · not scored".
- [ ] **Step 2: Pause.** A pause button in `DataRow` (Esc on web). While paused, show a sheet: "Paused" with Resume and End Ride, or "Trainer disconnected" with Resume disabled until it reconnects. End Ride asks once before it forfeits.
- [ ] **Step 3: Stay awake.** `npx expo install expo-keep-awake`; keep the screen on during a Ride. Pause when `AppState` leaves `active`.
- [ ] **Step 4: HomeScreen.** Replace Short/Standard/Long with the type's durations, resetting to a valid one when the type changes. Under Demo controls, add "Short demo Ride" (on by default) and a rider picker: Pads, Perfect, Fading, Cadence collapse, Disconnect.
- [ ] **Step 5: Check on web and the iOS simulator,** with evidence for each: a demo Ride of every type to the summary; a Shortcut and an Autopilot; pause and resume mid-Shortcut; the Disconnect rider; locking the simulator mid-Ride and returning to a paused Ride; End Ride; and the first 10 minutes of a full Threshold Ride, with the Rival in view.
- [ ] **Step 6: Run all checks and commit** `Ride the real Plan on screen, with pause and trainer loss`

No new automated tests: the decisions live in the session, and the screens only show them.

### Task 9: FIT export, docs and PR 2

**Files:**
- Modify: `src/app/SummaryScreen.tsx`, `docs/adr/0004-challenges-do-not-use-erg.md`, `docs/PRD.md`, `src/core/README.md`, `.claude/skills/verify-project/features/README.md`
- Move: `src/ui/export-ride-fit.ts` → `src/app/exportRideFit.ts`; `src/ui/ride-clock.ts` and its test → `src/app/`
- Test: `src/game/rideSession.test.ts`

- [ ] **Step 1: Add one seam test:** forfeit a session with a 60 s pause, pass its `result` to `buildRideFit`, decode it with `fit-file-parser` as `src/__tests__/ride-fit.test.ts` does, and expect the same watts in order, starting at `startedAtMs`, with no records during the pause.
- [ ] **Step 2: Summary button.** "Export FIT" for finished and Forfeited Rides, busy while exporting, showing `exportRideFit`'s message on failure.
- [ ] **Step 3: Docs.** ADR 0004: slope mode chosen, pending hardware (#16), and 90% / 80% as the rule. PRD: "Skia" ride screen → Unity (ADR 0003). Verify skill: replace the Surge row with Shortcuts (cap, hold, once only), point the frame-rate row at #41, and mark what Task 8 passed.
- [ ] **Step 4: Check on iOS:** export a finished and a Forfeited Ride; cancel the share sheet and retry.
- [ ] **Step 5: Run all checks, commit, and open PR 2** with "Closes #42". Comment on #14 and #15 with what now works. #15 still needs export from Ride history and a Strava upload.
