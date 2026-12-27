# Answering Attacks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** NPCs notice an Attack as it happens and each decides whether to go with it.

**Architecture:** A new pure module, `src/racing/attacks.ts`, spots Attacks from speeds alone and records each NPC's answer on the attacker. `stepRace` runs it before the riders move. An NPC that goes gets a new `cover` move; one that declines gets `letGoUntil`. `tactics.ts` rides both.

**Tech Stack:** TypeScript, Jest. No new dependencies.

**Spec:** [attack responses design](../specs/2026-12-27-attack-responses-design.md). Read it first.

## Global Constraints

- Pure and seeded: every random draw comes from the generator `stepRace` already builds from `r.seed`. No `Math.random`, no clock.
- Spotting never reads `effort` or watts, only speeds, positions and what is visible (braking, corners).
- Attack: at least **8%** faster for **2 s**, at most **30 s**.
- Decision **1 to 3 s** after spotting. Fresh Legs (**70%** or more): attacker **65%**, engine **50%**, sitter **25%**; falling linearly to **0 at 30%**; tired NPCs never go.
- Declining blocks chasing for **15 s**.
- No speed change for anyone beyond what Legs pay for. The rider and NPC attackers are treated the same.
- Load the `write-good-tests` skill before writing tests.
- Commit after each task with the trailer `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`.

## Review Focus

- The rider following an NPC's Attack on its wheel: it must not count as the rider attacking.
- Everyone accelerating together (start, corner exit, crest of a hill): no Attack.
- A partner coming past a coasting rider in a breakaway: no Attack.
- The attacker crashes, finishes or stops mid-Attack: covering NPCs drop the cover and carry on.
- Ten riders on a 6 m road with several covering at once: no overlaps or jams (`npm run race:sweep`).

---

### Task 1: Spot an Attack

**Files:**
- Create: `src/racing/attacks.ts`, `src/racing/attacks.test.ts`
- Modify: `src/racing/raceSim.ts` (`Racer` type and `createRace`: add `burst`, `attack`, `letGoUntil`)

**Interfaces:**
- Consumes: `Racer`, `roadGroups` from `breakaway.ts`, `speedAt`, `drafting`, `tactics.racePace`, `raceTuning.stoppedSpeed`.
- Produces:

```ts
export type Answer = { id: string; at: number; going: boolean | null }
export type Attack = {
  since: number
  easedSince: number | null
  endedAt: number | null
  answers: Answer[]
}
// Racer gains: burst: { since: number; group: string[] } | null   (null at the start)
//              attack: Attack | null                              (null at the start)
//              letGoUntil: number                                 (0 at the start)
export const attackTuning = {
  faster: 1.08,   // times the median pace nearby, and times race pace
  spot: 2,        // seconds
  longest: 30,
  eased: 3,       // seconds below the race-pace margin that end it
  rest: 10,       // seconds after one ends before the same rider can start another
  near: 30,       // meters either side that count as nearby
  react: [1, 3],  // seconds from spotting to deciding
} as const
export type Sense = { pace: (x: Racer) => number; cornering: (x: Racer) => boolean }
export function markAttacks(racers: Racer[], t: number, sense: Sense, random: () => number): Racer[]
export const attacking = (x: Racer): boolean  // attack !== null && attack.endedAt === null
```

**Rules:**
- *Nearby*: other riders within `near` meters that are unfinished, not spilled, not `aside`, and faster than `raceTuning.stoppedSpeed`. With nobody nearby, nothing new is spotted.
- *Fast*: `pace(x) >= faster * median(pace of nearby)` **and** `pace(x) >= faster * speedAt(tactics.racePace)`.
- *Not an Attack*: `x` or any nearby rider is `cornering`; `x.move.kind === 'cover'`; the rider directly ahead of `x`, within `drafting.wheel * 1.6`, is `attacking` (it is following).
- `burst` starts when a rider is first fast, remembering the ids of its `roadGroups` group at that moment; it clears as soon as the rider isn't fast.
- After `spot` seconds the Attack starts, with one `Answer` (`going: null`, `at: t + 1..3` from `random`) for each NPC id in `burst.group`.
- It ends (`endedAt = t`) after `eased` seconds below `faster * speedAt(racePace)` outside corners, after `longest` seconds, or when the attacker finishes, spills or stops.

- [ ] **Step 1: Write the failing tests.** Build racers from `createRace(1e5, 1)` spread with `meters` and `speed`; step `markAttacks` every 0.1 s with `pace: x => x.speed`, `cornering: () => false`, `random: () => 0.5`. Let `easy = speedAt(tactics.racePace)`.

```ts
it('spots a rider pulling away from the group, after 2 seconds')
// dog at 1.1 * easy, three NPCs at easy: attack null at t+1.9, set at t+2.1,
// answers ids = the three NPC ids, every at ≈ spotted + 2
it('does not spot a rider 5% faster than the rest')
it('does not spot the group speeding up together')          // all at 1.2 * easy
it('does not spot a pass of one slow rider among several')  // one NPC at 0.6 * easy, the rest at easy
it('does not spot a rider passing a coasting partner at about race pace') // pair: 0.85 * easy and 1.05 * easy
it('does not spot anyone in a corner')                      // cornering: () => true
it('does not count a rider following an attacker')          // NPC attacking 3.4 m ahead of an equally fast dog
it('ends when the attacker eases, and rests before another')
// eased for 3 s -> endedAt set; fast again 5 s later -> same attack.since; 11 s later -> new one
it('ends after 30 seconds and when the attacker spills')
```

- [ ] **Step 2:** `npx jest src/racing/attacks.test.ts` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `attacks.ts` and the three `Racer` fields.
- [ ] **Step 4:** `npx jest src/racing/attacks.test.ts && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** "Spot an Attack from how fast a rider pulls away".

### Task 2: Decide, and ride the answer

**Files:**
- Modify: `src/racing/attacks.ts`, `src/racing/tactics.ts`, `src/racing/breakaway.ts` only if a type needs it
- Test: `src/racing/attacks.test.ts`, `src/racing/tactics.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:

```ts
// tactics.ts
type MoveKind = ... | 'cover'
type Move = ... & { target?: string }            // on a cover: the attacker's id
// View gains: letGo: boolean
//             target: { onWheel: boolean; speed: number } | null   (null unless covering)
export const coverTuning = { odds: { attacker: 0.65, engine: 0.5, sitter: 0.25 }, fresh: 0.7, spent: 0.3, letGoSeconds: 15 } as const
export const coverOdds = (style: Style, legs: number, tired: boolean): number
// attacks.ts
export function answerAttacks(racers: Racer[], t: number, random: () => number): Racer[]
```

**Rules:**
- `answerAttacks`: for each `attacking` rider, settle answers with `going === null && at <= t`. Drop the entry (no penalty) if that NPC is finished or spilled, is ahead of the attacker by more than 1 m, or is on an `attack`, `sprint` or `cover` move. Otherwise `going = random() < coverOdds(...)`.
  - Going: `move = { kind: 'cover', target: attacker.id, effort: 1.4, from: t, least: t, until: t + 30, inBreak: move.inBreak }`. Keeping `inBreak` stops a partnership reading as "stops helping". If it replaced a `surge`, set `lastAttackEnd = t`.
  - Declining: `letGoUntil = t + 15`.
- `isHard` and `sprintsOut` include `cover`.
- `chooseMove`: after the sprint, `least` and `tired` checks, `if (now.kind === 'cover' && v.t < now.until && v.legs > tactics.breakLegs) return now`. The `chase` option scores -1 while `v.letGo`.
- `rideMove`, `cover`: with `v.target.onWheel`, effort `s.snap`, `follow: true`. Otherwise `follow: false` and effort `min(s.snap, max(1.02, effortFor(target.speed * 1.04 + 0.2, 1) / profile.ftp))`. With no target, ride as `sit`.
- `rideMove` while `v.letGo`: `sit`, `pull` and `break` are capped at `tactics.racePace`.

- [ ] **Step 1: Write the failing tests.**

```ts
// attacks.test.ts
it('never sends a tired NPC or one with 30% Legs, and sends by style with fresh ones')
// coverOdds: tired -> 0; 0.3 -> 0; 0.5 attacker -> 0.325; 0.7 and 1 -> 0.65 / 0.5 / 0.25
it('gives the same answer to the rider’s Attack and an NPC’s')
// identical NPC and random, attacker dog vs attacker NPC: same going and same move except target
it('marks a decline with 15 seconds of letting go')
it('asks nothing of an NPC already attacking or sprinting')  // entry removed, letGoUntil unchanged
// tactics.test.ts
it('keeps covering past its next decision')
it('does not chase what it chose to let go')   // dropped view, letGo true -> not 'chase'; false -> 'chase'
it('rides no harder than race pace while letting go') // rideMove effort <= tactics.racePace * ftp on a wheel
it('goes around others to reach the attacker, and settles on its wheel') // follow false, then true
```

- [ ] **Step 2:** `npx jest src/racing/attacks.test.ts src/racing/tactics.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Same command plus `npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** "Let each NPC decide whether to go with an Attack".

### Task 3: Run it in the Race

**Files:**
- Modify: `src/racing/raceSim.ts` (`stepRace`, `ride`)
- Test: `src/racing/raceSim.test.ts`

**Interfaces:**
- Consumes: `markAttacks`, `answerAttacks`, `attacking`, `View.letGo`, `View.target`.

**Rules:**
- In `stepRace`, after `markBreakaway` and building `random`: `markAttacks` then `answerAttacks`.
- `pace`: on a Route, `x.speed * speedAt(tactics.racePace) / steadySpeed(road, tactics.racePace, routeSlope(road.layout, x.meters))` (the conversion `flatView` uses); otherwise `x.speed`.
- `cornering`: on a Route, `x.traps.brakingSince !== null`, or within `tactics.cornerRun` meters past `lastCornerExit`; otherwise false.
- View: `letGo = r.t < x.letGoUntil`; `target` from the racer named by `move.target`: `onWheel` when the rider directly ahead is the target or is covering the same target; `speed` flattened like `speedAhead`.
- A `cover` sees the whole pack (the same `around(..., true)` case as `break`).
- A `cover` is `done` (becomes `sit`) when the target is no longer `attacking`, Legs are at `tactics.breakLegs` or the NPC is tired, or the target is more than `tactics.giveUpGap` ahead.
- Carry `burst`, `attack` and `letGoUntil` through both return paths of `ride`.

- [ ] **Step 1: Write the failing tests.** Add a `pack(seed, legs)` helper: 4 riders on a flat 6 m road at 200 s, NPCs in a line with the rider third, `lastAttackEnd: 200`, `nextThink` from 200; ride 30 s at 0.8, then the attack at 1.6.

```ts
it('brings fresh NPCs after a rider who attacks, sooner than a gap would')
// over seeds 1..10, in at least 7 some NPC is on a 'cover' move within 6 s
it('lets a rider go when the field is spent')       // legs 0.3: no 'cover' in any of seeds 1..10
it('does not have an NPC chase within 15 seconds of declining')
it('sees no Attack in a steady ride through corners')
// createRouteRace over routes[0] ridden at 0.9 for 300 s: dog.attack stays null
```

- [ ] **Step 2:** `npx jest src/racing/raceSim.test.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement the wiring.**
- [ ] **Step 4:** `npm test` — Expected: PASS except pinned values that depend on the seed (`fieldSize.test.ts` finish times, possibly `raceSim.test.ts` win counts). Report the old and new numbers; update pinned times. **If a win count or behavior assertion fails, stop and report it instead of loosening it.**
- [ ] **Step 5: Commit** "Have NPCs answer Attacks in a Race".

### Task 4: Tell the rider

**Files:**
- Modify: `src/racing/raceDisplay.ts`, `GLOSSARY.md` (Attack entry)
- Test: `src/racing/raceDisplay.test.ts`

**Interfaces:**
- Consumes: `dogOf(r).attack.answers`.

**Rules:** Once the rider's Attack has at least one answer and none is `null`, `callout` adds news dated at the latest `at`: `"<Name> is on your wheel"`, `"<Name> and <Name> are on your wheel"`, `"<N> rivals are on your wheel"` for three or more, or `"Nobody goes with you"`. Glossary: add "NPCs decide whether to go with one as they see a rider pull away." to Attack.

- [ ] **Step 1: Write the failing test** `says who went with the rider’s Attack, once everyone has decided`: one still `null` → null; one going of three → `"<Name> is on your wheel"`; two → the "and" form; three → `"3 rivals are on your wheel"`; none → `"Nobody goes with you"`; 5 s after the last `at` → null.
- [ ] **Step 2:** `npx jest src/racing/raceDisplay.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Same command — Expected: PASS.
- [ ] **Step 5: Commit** "Say who went with the rider’s Attack".

### Task 5: Measure, tune and verify

**Files:**
- Modify: `attackTuning` / `coverTuning` only if a target is missed; `docs/race-sweep.md` for any known failure; the spec, with a "Found while building" section.

- [ ] **Step 1:** With a scratch script (not committed), run 200 Races per case: flat 6 m, 4 riders, rider third, 30 s at 1.6 then 1.0. Report the share with someone within 13.2 m of the rider 10 s in, with every NPC fresh and with every NPC at 40% Legs. Targets: **about 8 in 10** fresh, **fewer than 2 in 10** at 40%. Also report 1.3, and the spec's before-table rerun.
- [ ] **Step 2:** Count Attacks spotted in 50 steady Races (rider at 0.95, `cornering` as in the sim) on a Route and on flat: report any where the rider is marked attacking.
- [ ] **Step 3:** `npm test && npm run typecheck && npm run lint && npm run format:check` — Expected: all pass.
- [ ] **Step 4:** `npm run race:sweep` — Expected: 0 failures. `npm run race:sweep -- --seeds 15` — Expected: nothing beyond the failures already in `docs/race-sweep.md`.
- [ ] **Step 5: Commit** "Tune how NPCs answer Attacks".
