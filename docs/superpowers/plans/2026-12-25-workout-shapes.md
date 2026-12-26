# Workout Shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Training Rides follow a Pyramid, Ladder or Mixed shape, shown in full before the Ride starts.

**Architecture:** The pure Plan Builder (`src/core/plan.ts`) picks a shape from a seed and gives each Challenge its own length and target. The setup screen draws the same Plan the Ride will use. The Ride Engine already reads each phase's own duration and watts, so it does not change.

**Tech Stack:** TypeScript, React Native / Expo, Jest.

**Spec:** `docs/superpowers/specs/2026-12-25-workout-shapes-design.md`

## Global Constraints

- Total Challenge time, total Ride time and Challenge count are the same as today.
- Time-weighted average Challenge power equals today's Depth target, within 1 W.
- Swing in % of FTP: Endurance 3, Threshold 5, VO2 Max 7. Endurance stays within 56–75% of FTP.
- A deeper Depth is never easier for the same shape and seed.
- Recoveries, warm-up, cool-down, Rep, Compliance, rivals and the Map do not change.
- No new dependencies.
- Load `~/.agents/skills/write-good-tests/SKILL.md` before writing tests. Static UI gets no test.
- Run `npm ci` once first; this worktree has no `node_modules`.

## Review Focus

- FTP at the app's lowest or highest limit: every type, length and shape builds without throwing (Task 1).
- A two-Challenge Ride (30-minute Threshold): Mixed must not be identical to Ladder (Task 1).
- Ride count 0 or very large: always a valid shape (Task 1).
- The previewed Ride and the started Ride differ, for example in demo mode: the full-length Plan must be the same (Task 1).
- Ten Challenges on a narrow phone (75-minute VO2 Max): the chart and list stay readable and Start stays reachable (Task 2).

---

### Task 1: Shapes in the Plan Builder

**Files:**
- Create: `src/core/random.ts` (move `seededRandom(key: string): () => number` out of `run-generator.ts`, unchanged)
- Modify: `src/core/run-generator.ts`, `src/core/plan.ts`, `src/app/ridePlan.ts` (pass `seed` to `buildPlan`)
- Test: `src/core/plan.test.ts`, `src/app/ridePlan.test.ts`

**Interfaces:**
- Produces: `export type WorkoutShape = 'pyramid' | 'ladder' | 'mixed'`
- Produces: `PlanInput` gains `seed: number`; `Plan` gains `shape?: WorkoutShape`, always set by `buildPlan`

**Algorithm** (the tests do not fully determine it):

- Shapes available: `['pyramid', 'ladder', 'mixed']`, or `['ladder', 'mixed']` for two Challenges. `shape = available[seed % available.length]`.
- Levels `h` for `n` Challenges:
  - ladder: `-1 + 2i / (n - 1)`
  - pyramid: `r = -|i - (n - 1) / 2|`, rescaled so the smallest is -1 and the largest 1
  - mixed: the ladder levels, Fisher–Yates shuffled with `seededRandom(JSON.stringify(['mixed', seed]))`; if the result is still ascending, reverse it
- Weight `w = 1 - 0.4h`. Duration is `totalChallengeMs × w / Σw`, floored, with the leftover milliseconds given one each to the first Challenges.
- `m = Σ(w·h) / Σw`. Target is `watts(base + swing × (h - m))`, where `base = min(start + depth - 1, cap)`. Endurance clamps to the zone 2 watts, as now.
- Keep the existing `RangeError` checks. "Challenge above support targets" applies to the easiest Challenge.
- Endurance Drills stay on every second Challenge, centred in that Challenge's own duration.

- [ ] **Step 1: Write the failing tests** in `plan.test.ts`. Pass `seed` in every existing `buildPlan` call.

```ts
test('a VO2 Max Ladder gets shorter and harder every Challenge', () => {
  const plan = buildPlan({ levelType: 'vo2Max', durationMinutes: 60, depth: 1, ftpWatts: 200, seed: 1 })
  const hard = plan.phases.filter((p) => p.kind === 'challenge')
  expect(plan.shape).toBe('ladder')
  expect(hard.map((p) => Math.round(p.durationMs / 1000))).toEqual([378, 347, 316, 285, 255, 224, 193, 162])
  expect(hard.map((p) => p.targetWatts)).toEqual([204, 208, 212, 216, 220, 224, 228, 232])
})
```

Also add, looping over every Level Type, offered length and seeds 0, 1, 2:

- `every shape keeps today's Challenge time and average power`: at FTP 240 and Depth 1, 4 and 8, the Ride totals `durationMinutes × 60_000`, and `Σ(durationMs × targetWatts) / Σ durationMs` is within 1 of `round(240 × min(start + depth - 1, cap) / 100)` (start/cap: 65/71, 95/102, 108/115).
- `takes turns between shapes`: seeds 0, 1, 2 give pyramid, ladder, mixed for 60-minute VO2 Max; seed `Number.MAX_SAFE_INTEGER` gives one of the three.
- `a two-Challenge Ride alternates Ladder and Mixed, which differ`: 30-minute Threshold, seed 0 is ladder, seed 1 is mixed, and their Challenge targets are not equal.
- `a Pyramid peaks in the middle`: 60-minute VO2 Max, seed 0: targets rise to the middle pair, then mirror back down.

Update the existing tests:
- Depth test: use the same `seed` across depths (the assertions stay).
- FTP scaling test: assert the fixed warm-up, recovery and cool-down watts as now, and that Challenge watts at FTP 200 are within 1 of twice those at FTP 100.
- Zone 2 and low-FTP tests: loop over seeds 0, 1, 2.

In `ridePlan.test.ts`, run the existing `ftpLimits.min` / `ftpLimits.max` loop over seeds 0, 1, 2, and add:

```ts
test('a demo Ride credits the same Plan the preview shows', () => {
  const input = { type: 'VO2 Max', minutes: 60, depth: 3, ftp: 240, seed: 5 } as const
  expect(buildRide({ ...input, demo: true }).credited).toEqual(buildRide({ ...input, demo: false }).credited)
})
```

- [ ] **Step 2: Run** `npx jest src/core/plan.test.ts src/app/ridePlan.test.ts`. Expected: the new shape tests FAIL (`plan.shape` is undefined).
- [ ] **Step 3: Implement** as described above. The swing values go in `PLAN_TUNING` as `swingPercent`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`. Expected: all pass. Report any test that failed because it assumed equal Challenges, and why the new expectation is right.
- [ ] **Step 5: Commit** `Vary Training Ride intervals by workout shape`.

---

### Task 2: Show the whole Ride before starting

**Files:**
- Create: `src/app/PlanPreview.tsx`
- Modify: `src/app/RideSetupScreen.tsx` (below the Ride length panel), `GLOSSARY.md`

**Interfaces:**
- Consumes: `buildRide(...).credited: Plan`, `Plan.shape`
- Produces: `export function PlanPreview({ plan }: { plan: Plan }): JSX.Element`

- [ ] **Step 1: Build `PlanPreview`** as a `Panel`:
  - Heading: `Pyramid`, `Ladder` or `Mixed`.
  - Bar chart: one bar per phase, `flex: durationMs`, height in proportion to `targetWatts`. Challenges use `color.primary`, other phases `color.raised`. Give the chart one `accessibilityLabel` naming the shape and the Challenge count.
  - One compact, wrapping entry per Challenge: `1 · 6:18 · 204 W`.
- [ ] **Step 2: Add it to the setup screen** with `buildRide({ type, minutes: rideDurations[type][length]!, depth: profile.depths[type], ftp: profile.ftp, seed: profile.rideCount, demo: false }).credited`. These are the same inputs `App.tsx` uses to start the Ride.
- [ ] **Step 3: Add to `GLOSSARY.md`** under Training: **Workout Shape**: the pattern of Challenge lengths and targets in a Ride: Pyramid, Ladder or Mixed. _Avoid_: Level, pattern.
- [ ] **Step 4: Check in the browser build.** At phone and desktop widths, view 30-minute Threshold, 60-minute VO2 Max, 75-minute VO2 Max and 120-minute Endurance. The preview updates with each choice and Start stays reachable. Start a demo Ride and confirm its Challenge targets match the preview in order.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run lint`, then commit `Preview the whole Training Ride before starting`. Keep before and after screenshots for the PR.
