# Shared chasing implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Riders left behind a breakaway share the chase, refuse to pull, and give up when it is hopeless.

**Architecture:** A new pure module `src/racing/chase.ts` holds each rider's choice and the giving up. `markBreakaway` counts turns in chasing groups as it does in the breakaway. `chooseMove` and `rideMove` gain a `work` move that rotates like part 1's `break`.

**Tech stack:** TypeScript, Jest, the race sweep.

**Spec:** [docs/superpowers/specs/2026-12-27-shared-chasing-design.md](../specs/2026-12-27-shared-chasing-design.md). Read it first; its Targets table is the acceptance check.

## Global constraints

- The sim stays pure and seeded: all randomness comes from the Race's `draws`.
- NPCs never see watts, and pay for every effort from their Legs. No rubber-banding.
- The rider's turns are judged as an NPC's. No director assigns turns (ADR 0008).
- No new dependency, input, storage or network use.
- Odds on fresh Legs: engine 0.9, attacker 0.7, sitter 0.15; full at Legs 0.7, nothing at 0.3, nothing when tired.
- Unhelped turns before stopping: engine 3, attacker 2, sitter 1 (`unansweredFor`).
- Give up: gap over 170 m, or not shrunk over 60 s. Chase again: under 100 m and shrinking.
- Turns end with 1,000 m left (`tactics.truce`); no chase before 500 m (`tactics.neutralMeters`).
- Call-outs, exactly: "Pepper and Tread are chasing" (one name: "Pepper is chasing"; three or more: "3 rivals are chasing"), "Nobody will pull", "The chase has given up". Only when the rider is in the chasing group.
- This repository is public. Test in the browser first. `npm run check` passes before a PR.
- Load the `write-good-tests` skill before writing tests.

## Review focus

1. A chase group splits, merges or is caught mid-turn: no rider is left swapping off, stuck wide or stopped.
2. The rider is at the head of a chasing group and cannot swing off: an NPC comes past after its turn, and the Dog is not boxed in behind pullers.
3. A chase turn reads as an Attack and sets the whole group covering.
4. A lapped or far-back rider counts the breakaway's gap the wrong way on a looped course and chases forever.
5. The call-out flaps as workers rotate or recover.

## Where today's code assumes "front" means "nobody ahead"

A chasing group's head has the breakaway ahead, so `seen.ahead` is not null. In `stepRace` (`raceSim.ts`), `frontSince`, `dropping()`, the flat-road `swapping` and the Route `swapping` in `stepOnRoad` all assume otherwise. For a chasing rider they must use "head of my road group".

---

### Task 1: Chase state

**Files:** Create `src/racing/chase.ts`, `src/racing/chase.test.ts`. Modify `src/racing/raceSim.ts` (the `Racer` type, `createRace`, `stepRace`).

**Interfaces produced:**

```ts
export type Chase = { works: boolean; gap: number; since: number; gaveUp: boolean }
export const chaseTuning: { odds: Record<Style, number>; hopeless: 170; retry: 100; stall: 60; shrink: number; effort: number; turnShare: number; easy: number }
export const chaseOdds: (style: Style, legs: number, tired: boolean) => number
/** Sets `chase` on every rider behind a breakaway and clears it on the rest. Call after `markBreakaway`. */
export function markChase(racers: Racer[], t: number, random: () => number): Racer[]
/** No other rider has had a turn since this one's `unanswered`th-last. */
export function unhelped(self: Racer, others: Racer[], unanswered: number, t: number, refusing: boolean): boolean
```

`Racer` gains `chase: Chase | null` (null at the start). `chase.gap` is the best gap so far to the breakaway's last rider, and `since` when it was set; it only counts as shrunk by at least `shrink` meters. The rider gets a `Chase` too (`works: true`). `unhelped` keeps `freeloaded`'s grace: within `breakawayTuning.answerSeconds` of the latest turn nobody is judged unless already refusing.

- [ ] Write failing tests in `chase.test.ts`, building riders as `breakaway.test.ts` does with `at(...)`:
  - odds: `chaseOdds('engine', 0.7, false) === 0.9`, `('sitter', 1, false) === 0.15`, `('attacker', 0.3, false) === 0`, tired is 0.
  - the choice is drawn once per breakaway and kept when the group splits or merges; it is cleared when the breakaway ends.
  - a gap of 171 m gives up at once; a gap unchanged for 60 s gives up and one at 59.9 s does not; after giving up, 120 m shrinking stays given up and 99 m shrinking chases again.
  - `unhelped` is false when one of three others has had a turn, and true when none has.
- [ ] Run `npx jest src/racing/chase.test.ts`; expect failure.
- [ ] Implement, call `markChase` in `stepRace` after `markBreakaway` using the Race's `draws`, run the tests, commit.

### Task 2: Turns in a chasing group

**Files:** Modify `src/racing/breakaway.ts`, `tactics.ts`, `raceSim.ts`, `attacks.ts`; tests in `breakaway.test.ts`, `tactics.test.ts`, `raceSim.test.ts`, `attacks.test.ts`.

**Consumes:** Task 1.

**Produces:** `MoveKind` gains `'work'`; `Move` gains `inChase?: boolean`; `View` gains `chasing: 'work' | 'sit' | 'off' | null` and `atHead: boolean`.

`chasing` is null when `chase` is null, the rider is alone in its group, `left <= tactics.truce` or `meters < tactics.neutralMeters`. It is `'off'` when given up, `'sit'` when `works` is false, the rider is tired, `t < letGoUntil`, its Legs are too low (`tactics.breakLegs`, or `legTuning.recovered` to start), or it is `unhelped`; otherwise `'work'`. A lone rider behind a breakaway keeps today's chase, except that once given up it has none.

Behaviour in `chooseMove` / `rideMove`:

- `'work'`: the same shape as the `break` block: `work` moves, `swap` once at the head for `turn * chaseTuning.turnShare`, both with `inChase`. No other options.
- `work` effort at the head: `min(snap, max(chaseTuning.effort, effortFor(speedAhead * 1.04 + 0.2, 1) / ftp))`. Behind: follow the wheel, and come past a leader who has had its turn, as `break` does.
- `'sit'`: always `sit`, never `chase` or `pull`; at the head it rides `chaseTuning.easy`.
- `'off'`: at the head it is scored as if on the front (`gapAhead: null`), with no `chase`; it races for the places behind.

`markBreakaway` also marks `headSince`, `workSince` and `turnAt` for the head of every group of two or more behind a breakaway, and keeps their `pulls`. `stepRace` records a pull on a swap with `inChase`, and treats `work` like `break` for `wholePack`. In `attacks.ts`, a rider whose move has `inChase` is not pulling away, as with `cover`.

- [ ] Write failing tests:
  - in a Race with three NPCs 100 m behind the rider, over two minutes at least two NPCs head the chasing group for 5 s or more, and the busiest has at most 60% of that time (all engines, fresh).
  - the head swings off and ends up at the back, on a flat single-file race and on a 12 m road.
  - an NPC comes past a rider who has headed the chase for a turn.
  - a tired NPC's `chasing` is never `'work'`; a `'sit'` view never returns `chase` or `pull`.
  - a lone helper among two passengers carries on; with only a coasting rider it stops.
  - given up: no `work` or `chase` move within 30 s.
  - a `work` pull-through 8% faster than the group is not spotted as an Attack.
- [ ] Run them; expect failure. Implement; run; commit.

### Task 3: Targets and tuning

**Files:** Create `tooling/chase-targets.js`. Modify `package.json` (`race:chase`), `docs/race-sweep.md`.

The script reuses `race-sweep.js`'s loader (move it to a shared file, don't copy it). It rides the spec's Targets table and bullet measures over 200 seeds, 4 and 10 riders, on flat 6 m, with "no chase" set by `letGoUntil` on every NPC. Setup: ride at 0.9 until the leader passes 900 m, then put the rider `gap` m ahead of the front NPC, set the NPCs' Legs or styles, and ride the Dog at 1.15. "Caught" is the front NPC within `drafting.reach`. A sitters-only field takes the sitter profiles from `field`, keeping each NPC's strength multiplier. It prints each measure beside its target and exits 1 on a miss.

Today's values, for comparison (caught in 2 min, n4/n10): fresh mixed 60 m 86/91%, 100 m 61/57%; Legs 0.4 at 60 m 17/12%; sitters 60 m 41/35%. Breakaway share of race time at 0.9 steady: 54-56% and 21-23% (10 km and 25 km).

- [ ] Write the script and run it.
- [ ] Tune only `chaseTuning` until every target is met. Do not loosen a target: report one that cannot be met, with the best numbers reached.
- [ ] Run `npm run race:sweep`, `-- --seeds 15` and `-- --seeds 40`. Failures and Races held up over 30 s must be no more than `docs/race-sweep.md` lists (defaults: none; 15: four; 40: eleven, and 21 held up). Update that list with what you find.
- [ ] Run `npm test`; update pinned times that changed because the draws moved, never an assertion about behaviour. Commit.

### Task 4: Call-outs and words

**Files:** Modify `src/racing/chase.ts`, `raceDisplay.ts`, `raceDisplay.test.ts`, `GLOSSARY.md`, the spec ("Found while building").

**Produces:** `Racer.chaseNews: { state: 'working' | 'refusing' | 'done'; at: number } | null`, kept for the rider only, set from the rider's chasing group with `nextDeal`'s rule (changes only with state). `working`: some NPC in the group has `move.inChase`. `refusing`: none has, 10 s after the chase began. `done`: given up. `callout` reads names from the NPCs working now.

- [ ] Write failing tests for the five texts, no call-out when the rider is in the breakaway, and one call-out while workers rotate.
- [ ] Implement, add **Chase** to the glossary, run `npm run check`, commit.

## Security review: handling its concerns

No new input, storage, network use or dependency. These robustness rules are part of the tasks above, each with a test.

1. **Coasting is not a turn (Task 2).** A non-worker at the head must never count as having a turn, at any Difficulty. In a chasing group, count turns only for a rider on a `work` move, and for the Dog by part 1's effort rule. `easy` alone is not enough.
2. **A Spill does not end the breakaway's chase (Task 1).** Keep `chase` for `breakawayTuning.rejoinSeconds` after the breakaway disappears, so choices and `gaveUp` are not redrawn.
3. **One gap for a group (Task 1).** A chasing group's gap and `gaveUp` come from its head; every member holds the same `gap`, `since` and `gaveUp`, including after a split or merge. When the breakaway's last rider changes, keep the 60 s clock and move the best gap by the distance between the old last rider and the new one: a reset would mean a breakaway taking turns is never given up. Keep tracking after giving up.
4. **Looped courses (Task 1).** The gap is the difference of cumulative `meters`, never `roadGap`. Test a gap near one lap.
5. **Turn history (Tasks 1 and 2).** Clear `pulls` when a rider goes from the breakaway to a chasing group. `unhelped` with no others is false.
6. **`inChase` cannot stick (Task 2).** Clear it wherever a move is ended early in `stepRace`.
