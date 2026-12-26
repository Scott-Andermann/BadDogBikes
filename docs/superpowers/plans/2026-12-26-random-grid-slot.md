# Random Grid Slot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Order of roles comes from AGENTS.md: Security review, then Coder, then Quality.

**Goal:** The player starts each Race in a random grid slot.

**Architecture:** `createRace` swaps the rider's grid position with a seeded random slot. `createRouteRace` keeps that order when it rebuilds a narrow grid.

**Tech Stack:** TypeScript, Jest.

**Spec:** docs/superpowers/specs/2026-12-26-random-grid-slot-design.md

## Global Constraints
- Every slot from 0 to `fieldSize - 1` is equally likely.
- The slot comes from the Race seed.
- The rider stays at index 0 of `racers`.
- No new setting. Warm-up, Route Rides and rival picking are unchanged.

## Review Focus
- Narrow Route: the rebuilt single-file grid must not return the rider to the front (tested).
- Ten riders: all ten slots are reachable and nobody shares one (tested).
- Fixed seed in the test mode: same grid every time (tested).
- A rider starting at the back: lap times still record, since rivals already start behind the line (existing lap timer covers it; check in QA).
- Race balance: scripted riders in `riders.ts` now start anywhere; the style-win test must still hold (existing test).

---

### Task 1: Seeded grid slot

**Files:**
- Modify: `src/racing/raceSim.ts` (`createRace`, `createRouteRace`)
- Test: `src/racing/fieldSize.test.ts`
- Update: the tests in `src/racing/` that assume the rider is at the front

**Interfaces:** signatures of `createRace` and `createRouteRace` are unchanged.

- [ ] **Step 1: Write the failing tests** in `fieldSize.test.ts`
  - `starts the rider in every grid slot about equally often`: seeds 1 to 400, four riders; the rider's `meters,lateral` takes 4 values, each between 60 and 140 times.
  - `keeps the random slot on a narrow single-file grid`: the Crit with a 4 m width section from 0 m, ten riders, seeds 1 to 200; the rider's `meters` takes 10 values.
- [ ] **Step 2:** `npx jest fieldSize` fails: one value only.
- [ ] **Step 3: Implement.** In `createRace`, after the NPCs are built, draw `Math.floor(random.next() * fieldSize)` and swap `meters` and `lateral` between index 0 and that index, before `random.seed()` is read. In `createRouteRace`, number the restricted grid by grid order (meters descending, then lateral descending), not by array index.
- [ ] **Step 4:** Update tests that pinned the front start. Keep what each one checks; change only the setup or the pinned values. A balance assertion that fails is reported to the user, not loosened.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run lint` pass. Commit.
