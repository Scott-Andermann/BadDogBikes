# Breakaway Partners Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** NPCs work with the rider and each other in a breakaway, stop helping a partner who sits on, race for themselves near the finish, and say so.

**Architecture:** A new pure module, `src/racing/breakaway.ts`, marks who is in a breakaway and keeps the turn records on each `Racer`. `tactics.ts` decides what an NPC does with that, `raceSim.ts` wires the two, and `raceDisplay.ts` turns changes into call-outs.

**Tech Stack:** TypeScript, Jest (`jest-expo`). No new dependency.

**Spec:** [2026-12-26-reactive-rivals-design.md](../specs/2026-12-26-reactive-rivals-design.md)

**Before coding:** AGENTS.md asks for a Security review of this plan first.

## Global Constraints

- A breakaway is the leading group: at most half the riders still racing, at least 25 m clear to form, after the neutral start. It lasts until the riders behind are within draft range (13.2 m).
- A turn from a partner is 5 seconds at the head. Unanswered turns before an NPC stops pulling: engine 3, attacker 2, sitter 1.
- The partnership ends with 1,000 m left, and ending it must not start the 75 s attack wait.
- Call-outs, exactly: `<Name> is working with you`, `<Name> won't pull`, `<Name> stops helping`. One per change.
- No rubber-banding: a partner never waits for a dropped rider or rides beyond its Legs.
- A rider alone off the front behaves as today.
- Races stay pure and seeded (ADR 0008). Do not add random draws.
- If an existing balance or finish-time test fails, report the old and new numbers. Do not change its bounds without the user's approval.

## Decisions this plan makes

- 1,000 m is measured like every other tactic distance, in flat-track meters (`View.left`), so on a hilly Route it is about the same riding time, not exactly 1,000 m of road.
- Riders in a Spill or pulled over count toward "still racing" but are in no group, so a crash behind doesn't dissolve a break.
- Joining a partnership ends an Attack or Surge at once.
- "At the head" means first by distance, so riders two abreast are never both leading.
- "Stops helping" covers both the finish and a partner whose Legs are spent.

## Review Focus

- The rider stops pedaling or spills while away: the partner rides on and nothing is left stuck (Task 2 test, race sweep).
- A rider behind spills: the break stays a break (Task 1 test).
- The gap hovers around draft range or 25 m: call-outs don't repeat every step (Task 1 test).
- A partner finishes: its records no longer count against anyone (Task 1 test).
- Two abreast on a wide road: passing to take a turn causes no overlap or stall (race sweep, Task 3).

---

### Task 1: Who is in a breakaway, and who has worked

**Files:**
- Create: `src/racing/breakaway.ts`
- Modify: `src/racing/raceSim.ts` (`Racer` type at :63, `racer()` in `createRace` at :235)
- Test: `src/racing/breakaway.test.ts`

**Interfaces:**
- Consumes: `Racer` (type only), `drafting.reach`.
- Produces:
  - `type Deal = { state: 'working' | 'refusing' | 'done'; at: number }`
  - New `Racer` fields: `inBreakaway: boolean` (false), `headSince: number | null` (null), `turnAt: number` (0), `pulls: number[]` (empty; this NPC's last turns), `deal: Deal | null` (null)
  - `breakawayTuning = { clear: 25, turnSeconds: 5 } as const`
  - `markBreakaway(racers: Racer[], t: number): Racer[]` (same order as given)
  - `partnersOf(racers: Racer[], self: Racer): Racer[]`: the other members of `self`'s group, head first, whether or not it is a breakaway
  - `freeloaded(self: Racer, partners: Racer[], unanswered: number): boolean`
  - `nextDeal(deal: Deal | null, working: boolean, refusing: boolean, t: number): Deal | null`

- [ ] **Step 1: Write the failing tests**

```ts
import { freeloaded, markBreakaway, nextDeal } from './breakaway'
import { createRace, type Racer } from './raceSim'

/** Four riders at these distances, in order. */
const at = (...meters: number[]): Racer[] =>
  createRace(1e5, 1).racers.map((x, i) => ({ ...x, meters: meters[i]! }))
const flags = (racers: Racer[]) => racers.map((x) => x.inBreakaway)

describe('who is in a breakaway', () => {
  it('needs 25 m to form, and lasts until the others are back in draft range', () => {
    expect(flags(markBreakaway(at(1020, 1017, 996, 993), 10))).toEqual([false, false, false, false])
    const formed = markBreakaway(at(1030, 1027, 1000, 997), 10)
    expect(flags(formed)).toEqual([true, true, false, false])
    const closing = formed.map((x, i) => (i < 2 ? x : { ...x, meters: x.meters + 13 }))
    expect(flags(markBreakaway(closing, 11))).toEqual([true, true, false, false])
    const caught = formed.map((x, i) => (i < 2 ? x : { ...x, meters: x.meters + 15 }))
    expect(flags(markBreakaway(caught, 11))).toEqual([false, false, false, false])
  })

  it('is at most half of those still racing', () => {
    expect(flags(markBreakaway(at(1030, 1027, 1024, 900), 10))).toEqual([false, false, false, false])
  })

  it('survives a Spill behind', () => {
    const racers = at(1030, 1027, 900, 800)
    racers[3] = { ...racers[3]!, aside: true }
    expect(flags(markBreakaway(racers, 10))).toEqual([true, true, false, false])
  })

  it('counts 5 seconds at the head as a turn, for the head only', () => {
    let racers = markBreakaway(at(1030, 1027, 900, 897), 10)
    racers = markBreakaway(racers, 14.9)
    expect(racers.map((x) => x.turnAt).slice(0, 2)).toEqual([10, 10])
    racers = markBreakaway(racers, 15)
    expect(racers.map((x) => x.turnAt).slice(0, 2)).toEqual([15, 10])
  })

  it('clears the records of a rider who drops out', () => {
    const formed = markBreakaway(at(1030, 1027, 900, 897), 10)
    formed[1] = { ...formed[1]!, pulls: [11], deal: { state: 'working', at: 10 } }
    const split = formed.map((x, i) => (i === 1 ? { ...x, meters: 950 } : x))
    const gone = markBreakaway(split, 20)[1]!
    expect([gone.pulls, gone.deal]).toEqual([[], null])
  })
})

describe('sitting on', () => {
  const [me, partner] = at(1030, 1027, 900, 897)
  it('is spotted after that many turns with none back, and forgiven after one', () => {
    const self = { ...me!, pulls: [20, 60] }
    expect(freeloaded(self, [{ ...partner!, turnAt: 10 }], 2)).toBe(true)
    expect(freeloaded(self, [{ ...partner!, turnAt: 30 }], 2)).toBe(false)
    expect(freeloaded(self, [{ ...partner!, turnAt: 10 }], 3)).toBe(false)
  })

  it('ignores a partner who has finished', () => {
    const self = { ...me!, pulls: [20] }
    expect(freeloaded(self, [{ ...partner!, turnAt: 10, finishedAt: 100 }], 1)).toBe(false)
  })
})

describe('a deal', () => {
  it('changes only when its state does', () => {
    const working = nextDeal(null, true, false, 10)
    expect(working).toEqual({ state: 'working', at: 10 })
    expect(nextDeal(working, true, false, 12)).toBe(working)
    expect(nextDeal(working, true, true, 14)).toEqual({ state: 'refusing', at: 14 })
    expect(nextDeal(working, false, false, 16)).toEqual({ state: 'done', at: 16 })
    expect(nextDeal(null, false, false, 16)).toBeNull()
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm ci` (this worktree has no `node_modules`), then `npx jest src/racing/breakaway.test.ts`
Expected: FAIL, cannot find module `./breakaway`.

- [ ] **Step 3: Implement the module and add the `Racer` fields**

Grouping is the same walk as `groupOf` in `raceSim.ts:427`: sort by `meters`, split where a gap exceeds `drafting.reach`, leave out riders who are finished, spilled or aside. "Still racing" for the half rule is every rider with `finishedAt === null`. A group qualifies when it is the leading one, is no more than half, and either a member already has `inBreakaway` or it is `clear` meters ahead of the next rider. Flag groups of one too, so a rider who bridges joins an existing break. A newly flagged rider gets `turnAt = t` and `pulls = []`. `headSince` is set on the group's first rider and null on everyone else. A rider not flagged gets `pulls = []` and `deal = null`. The neutral start is left to `tactics.ts`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest src/racing/breakaway.test.ts && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/racing/breakaway.ts src/racing/breakaway.test.ts src/racing/raceSim.ts
git commit -m "Mark breakaways and record who takes turns"
```

---

### Task 2: NPCs ride as partners

**Files:**
- Modify: `src/racing/tactics.ts` (`StyleTraits`, `styles`, `tactics`, `View`, `chooseMove`, `rideMove`)
- Modify: `src/racing/raceSim.ts` (`groupOf` at :427, `stepRace` at :636)
- Test: `src/racing/tactics.test.ts`, `src/racing/raceSim.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces:
  - `View`: `company` is removed. Added: `partners: number`, `breakaway: boolean`, `leaderSeconds: number` (seconds the rider directly ahead has been at the head of this group, else 0), `freeloaded: boolean`
  - `StyleTraits.unanswered`: engine 3, attacker 2, sitter 1
  - `tactics.truce = 1000`, `tactics.pullThrough = 1.2`
  - `export const unansweredFor = (style: Style): number`
  - `Racer.deal` and `Racer.pulls` kept up to date for NPCs

- [ ] **Step 1: Update the tactics tests**

In `tactics.test.ts`, the shared `view` gets `partners: 1, breakaway: true, leaderSeconds: 0, freeloaded: false` and loses `company`. The solo cases ("starts when an attack has opened a gap", "does not start without a gap", "does not start off riders who were already dropped") pass `{ partners: 0, breakaway: false }`. "takes in an NPC that has bridged to it" uses `breakaway` where it used `company`. "keeps a two-NPC break together" needs a third NPC at `meters: 1896.6`, so that two riders are half the field.

Add, importing `rideMove` too:

```ts
describe('a partnership', () => {
  it('takes in an NPC that never attacked', () => {
    expect(next(move('sit'), { gapAhead: 3.4, speedAhead: 13 })).toBe('break')
  })

  it('ends an attack or surge against a partner at once', () => {
    expect(next(move('attack', 130))).toBe('break')
    expect(next(move('surge', 160))).toBe('break')
  })

  it('leaves a group that is not a breakaway to race as usual', () => {
    expect(next(move('attack', 130), { breakaway: false })).toBe('attack')
  })

  it('stops pulling for a partner who sits on', () => {
    const refused = chooseMove(nova, { ...view, freeloaded: true }, move('break'), () => 0.5)
    expect([refused.kind, refused.inBreak]).toEqual(['sit', true])
  })

  it('ends with 1,000 m left', () => {
    expect(next(move('break'), { left: 1001 })).toBe('break')
    expect(next(move('break'), { left: 1000 })).not.toBe('break')
  })

  it('comes past a partner who has led for its own turn', () => {
    const behind = { ...view, gapAhead: 3.4, speedAhead: 14 }
    expect(rideMove(nova, { ...behind, leaderSeconds: 10 }, move('break'), 0.7).follow).toBe(true)
    expect(rideMove(nova, { ...behind, leaderSeconds: 16 }, move('break'), 0.7).follow).toBe(false)
  })
})
```

- [ ] **Step 2: Add the whole-Race tests to `raceSim.test.ts`**

```ts
/** The rider on the front with Nova on its wheel, a kilometer clear of the other two. */
function away(seed = 1): RaceState {
  const race = createRace(1e5, seed)
  const nova = field.sitter[1]
  const [first, second, third] = race.racers.slice(1)
  return {
    ...race,
    t: 200,
    racers: [
      { ...dogOf(race), meters: 2000, speed: 13 },
      { ...first!, id: nova.id, name: nova.name, style: 'sitter', profile: nova, meters: 1996.6, speed: 13, nextThink: 200 },
      { ...second!, meters: 1000, nextThink: 200 },
      { ...third!, meters: 996.6, nextThink: 200 },
    ],
  }
}

describe('riding away with an NPC', () => {
  it('takes turns with the rider and never attacks them', () => {
    let s = away()
    let led = 0
    for (let i = 0; i < 1200; i++) {
      s = stepRace(s, 0.1, 1)
      const npc = s.racers[1]!
      if (!npc.inBreakaway) continue
      expect(['attack', 'surge']).not.toContain(npc.move.kind)
      if (npc.meters > dogOf(s).meters) led++
    }
    expect(led).toBeGreaterThan(100)
  })

  it('stops pulling for a rider who only sits on', () => {
    let s = away()
    const states = new Set<string>()
    for (let i = 0; i < 1800; i++) {
      s = stepRace(s, 0.1, s.racers[1]!.move.kind === 'swap' ? 0.3 : 0.95)
      if (s.racers[1]!.deal) states.add(s.racers[1]!.deal!.state)
    }
    expect(states).toContain('refusing')
  })

  it('rides on without a rider who stops', () => {
    let s = ride(away(), 20, 1)
    s = ride(s, 30, 0)
    expect(s.racers[1]!.meters - dogOf(s).meters).toBeGreaterThan(drafting.reach)
    expect(s.racers[1]!.deal).toBeNull()
  })
})
```

Add `field` to the `./tactics` import and `drafting` to the `./physics` import.

- [ ] **Step 3: Run to see them fail**

Run: `npx jest src/racing`
Expected: the new `a partnership` and `riding away` cases FAIL.

- [ ] **Step 4: Implement the tactics**

In `chooseMove`:
- `partnered = !neutral && v.partners > 0 && v.breakaway && v.left > tactics.truce`.
- The `now.least` hold does not apply when `partnered` and `now.kind` is `'attack'` or `'surge'`.
- The breakaway branch runs when `v.legs > tactics.breakLegs` and either `partnered`, or `v.partners === 0 && !neutral && v.clear && escaping`. The finale sprint and `tired` checks stay ahead of it.
- Inside it, after the `swap` hold: if `v.freeloaded`, return `{ ...begin('sit', 0.92, 6, 12), inBreak: true }`.

In `rideMove`, case `'break'`: a turn is due when `v.gapAhead !== null && v.leaderSeconds > s.turn`. When due, `follow` is false and the effort is `min(tactics.pullThrough, max(move.effort, effortFor(v.speedAhead * 1.04 + 0.2, 1) / profile.ftp))`.

- [ ] **Step 5: Wire up `raceSim.ts`**

- At the top of `stepRace`, replace `r` with `{ ...r, racers: markBreakaway(r.racers, r.t) }`.
- Fill the new `View` fields from `partnersOf(r.racers, x)`; `breakaway` is `x.inBreakaway`, `leaderSeconds` uses the head's `headSince`, and `freeloaded` uses `unansweredFor(x.style)`. `groupOf` keeps returning `clear` and `dropped` only.
- When the new move is a `swap` with `inBreak`, the old one was not a `swap`, and `view.partners > 0`: append `r.t` to `pulls`, keeping the last 3.
- When an NPC leaves a break move because of the finish (`move.inBreak`, `view.partners > 0`, `view.left <= tactics.truce`, next move not `inBreak`): set `lastAttackEnd = -999`, after the existing assignment.
- After deciding, for an NPC with `inBreakaway` and partners, past the neutral start: `deal = nextDeal(x.deal, !!move.inBreak, view.freeloaded, r.t)`. Do this only on steps where `chooseMove` ran, and return `pulls` and `deal` from both the road and flat paths.

- [ ] **Step 6: Run the tests**

Run: `npx jest src/racing && npm run typecheck`
Expected: PASS. The `away` scenarios depend on tuned behavior. If one fails, trace it (print `t`, both `meters`, `move.kind`, `deal`) and fix the behavior or the scenario, without weakening what it asserts. For balance or finish-time failures, follow Global Constraints.

- [ ] **Step 7: Commit**

```bash
git add src/racing
git commit -m "Let NPCs work with the rider in a breakaway"
```

---

### Task 3: Call-outs, glossary and full check

**Files:**
- Modify: `src/racing/raceDisplay.ts` (`callout`), `GLOSSARY.md` (`Breakaway`)
- Test: `src/racing/raceDisplay.test.ts`

**Interfaces:**
- Consumes: `Racer.deal`, `partnersOf`.
- Produces: `callout(r, seconds)` signature unchanged; `RaceScreen.tsx` needs no edit.

- [ ] **Step 1: Write the failing test**

```ts
describe('what a partner says', () => {
  const race = createRace(1e5, 1)
  const npc = race.racers[1]!
  const say = (state: 'working' | 'refusing' | 'done', t = 101, gap = 3.4) =>
    callout({
      ...race,
      t,
      racers: [
        { ...race.racers[0]!, meters: 1000 },
        { ...npc, meters: 1000 - gap, deal: { state, at: 100 } },
      ],
    })

  it('names each change, for a few seconds, to a rider who is with them', () => {
    expect(say('working')).toBe(`${npc.name} is working with you`)
    expect(say('refusing')).toBe(`${npc.name} won't pull`)
    expect(say('done')).toBe(`${npc.name} stops helping`)
    expect(say('working', 105)).toBeNull()
    expect(say('working', 101, 40)).toBeNull()
  })
})
```

- [ ] **Step 2: Run to see it fail**

Run: `npx jest src/racing/raceDisplay.test.ts`
Expected: FAIL, received `null`.

- [ ] **Step 3: Implement**

`callout` picks the newest of the move shouts and the deals, by `move.from` or `deal.at`. A deal counts only for an NPC that is in `partnersOf(r.racers, dogOf(r))`.

- [ ] **Step 4: Update the glossary**

Replace the `Breakaway` entry's definition with: "Riders, no more than half of those racing, who get clear at the front. NPCs in one share the work with each other and the rider until near the finish. An NPC that Attacks and gets away alone is also in one." Keep its `_Avoid_` line.

- [ ] **Step 5: Run every check**

Run: `npm test && npm run typecheck && npm run lint && npm run race:sweep && npm run race:sweep -- --seeds 15`
Expected: all pass, except the two flat 6 m failures already listed in `docs/race-sweep.md` under `--seeds 15`. Report any other failure with its course, seed and time. Because seeds now play out differently, a changed set of failures needs tracing, not a raised limit.

- [ ] **Step 6: Commit**

```bash
git add src/racing GLOSSARY.md
git commit -m "Call out what a breakaway partner is doing"
```
