# Rigs, stats, Rep and Club Ranks

Status: built as a playable demo on 2026-12-18 while the user was away (they asked to skip review and keep building). Numbers below match `src/progression/tuning.ts`. Supplements [the PRD](../../PRD.md) and [the glossary](../../../GLOSSARY.md), and amends both (see "PRD and glossary changes"). Bound by [ADR 0001](../../adr/0001-game-never-compromises-the-workout.md).

> The Stats, item budgets and Dog stats below were replaced by [race traits](2026-12-20-race-traits-design.md) on 2026-12-20. Rep, Chain, Club Ranks and Offers still apply, without Hustle.

## Intent

The rider builds their own character, a **Rig**: a Dog, a Bike and Accessories. Bikes and Accessories carry stats that change how the game plays. Riding earns **Rep**, a lifetime points total. Rep milestones, called **Club Ranks**, unlock better Bikes, Accessories and Dogs.

Why: the PRD's long-term loop (spending Bones on Dogs and cosmetics) is thin. Players need a character they made themselves, and a visible lifetime goal that grows with every Ride. Rep is earned only by riding and passing Challenges, so all progression comes from training.

## Goals

- A rider can build and change a Rig from a small starting selection on their first launch.
- Every item has stats. Choosing items is a real trade-off, not just picking the highest number.
- Every Ride earns Rep, including losses and Forfeits. Passing, keeping Streaks and riding on consecutive days earn more.
- Club Ranks arrive quickly at first and then slow to a long tail. A rider on three Rides a week reaches a new Rank about every one to two weeks for the first several months.

## Non-goals

- Spending lifetime currency. Rep is never spent and never lost.
- Item upgrading, crafting, duplicates or random loot boxes.
- Monetization (still out of scope in the PRD).
- Social comparison of Rigs or Rep (no PvP in v1).

## Anti-goals: failure even if it technically works

- **Gear makes the workout easier.** No stat touches ERG targets, the Plan, Compliance tolerance or the cadence floor (ADR 0001).
- **A daily streak that punishes rest days.** Structured training needs rest. A Chain that requires riding every day would push riders to overtrain or quit.
- **Farming.** Short junk Rides must not out-earn real training.
- **Fear of missing out.** An item you didn't pick stays available in later Rank offers.

## Approaches

**Economy: chosen A.**
- **A (chosen): Rep is the only lifetime number, and Bones stay inside a Run.** Each Club Rank lets the rider pick 1 of 3 new items. This is the simplest model and the closest to how the user described it. Trade-off: the rider can't save up for one specific item. Offers soften this by always including at least one new item for the slot the rider has the fewest choices in.
- B: Rep milestones open a tier and Bones buy items from it. Gives more control but requires two lifetime numbers. Not chosen.

**What stats can affect: game layer only.** Stats that raise or lower Plan targets were rejected by ADR 0001. Purely cosmetic items were rejected because the user wants stats. Stats change the race, Shortcuts, Streak protection, Reward luck and the Rep multiplier.

## Terms (new)

| Term | Meaning |
| --- | --- |
| **Rig** | The rider's build: 1 Dog, 1 Bike, and up to 3 Accessories (Head, Neck, Trail). Locked when a Ride starts. |
| **Bike** | Rig item carrying the largest stats. |
| **Accessory** | Rig item for one slot (Head, Neck, Trail). Smaller stats. Accessories replace the PRD's "cosmetics" (collars, neon trails). |
| **Stat** | One of Burst, Lungs, Grit, Nose, Hustle. |
| **Rep** | Lifetime points earned by riding. Never spent and never lost. |
| **Chain** | Count of consecutive riding days. Rest days are allowed within limits (below). |
| **Club Rank** | A Rep milestone. Each Rank grants an **Offer**. |
| **Offer** | A choice of 1 of 3 items from the pool that is unlocked at that Rank. |

"Avatar" stays banned (glossary). Use Rig for the whole build and Dog for the character.

## Stats

Each stat on a Rig is the sum of its items, clamped to **0–10**. Every value below is a tuning constant and lives in one module.

| Stat | Effect | Formula | At 10 |
| --- | --- | --- | --- |
| **Burst** | Ground gained on a Shortcut | gain × (1 + 0.05 × Burst) | +50% |
| **Lungs** | Shortcuts that open per Challenge | 1 + ⌊Lungs / 4⌋ | 3 (at 8+) |
| **Grit** | Streak Shields per Run. A Shield keeps the Streak alive through one lost Challenge. | ⌊Grit / 5⌋ | 2 Shields |
| **Nose** | Chance to raise a Pass's Reward one Grade. Also improves Shop and Event options. | 3% × Nose | 30% |
| **Hustle** | Multiplier on Rep earned in the Ride | × (1 + 0.02 × Hustle) | +20% |

Rules that hold no matter what the stats are:
- Every Shortcut raises the target +10% for 20–30 s, capped at about 150% FTP. More Shortcuts add opt-in work and never remove it. Ground accrues only while the rider holds the raised target; riding the Plan instead still complies.
- **A race can only be won with a Pass.** A Shortcut win or a Boss win requires the Challenge to be a Pass first. Burst only decides the race margin between Passes. Gear never wins a race the rider didn't earn, and Depth (harder Plans) still requires real work.
- A Shield still gives a Grey Reward and does not raise the Streak multiplier. It only stops the Streak resetting.
- Nose never upgrades a loss and never upgrades past Gold.
- Upgrades bought in a Run can stack on Rig stats, but the 0–10 clamp still applies.

## Items

### Budgets

An item's **net stat points** are its positive points minus its penalty points. From Tier 2 up, items carry one penalty so each item has a clear strength and weakness.

| Tier | Unlocked at Ranks | Bike (+ / −) | Accessory (+ / −) |
| --- | --- | --- | --- |
| Starter | Rank 1 | +4 / 0 | +1 / 0 |
| 1 | 2–4 | +5 / 0 | +2 / 0 |
| 2 | 5–8 | +7 / −1 | +3 / −1 |
| 3 | 9–12 | +9 / −2 | +4 / −1 |
| 4 | 13–16 | +11 / −2 | +5 / −1 |
| 5 | 17–20 | +13 / −3 | +6 / −2 |

A Tier 5 Rig can put about 20 net points across five stats, each capped at 10. No Rig can max out every stat, so specializing is required.

### Dogs

Each Dog gives **+2 to one stat** and a **starting perk** (the PRD's Dog perks: Run-scoped game effects that also obey ADR 0001). Dogs have no slots and no tiers.

### Starting selection (Rank 1, owned from the first launch)

| Item | Slot | Stats |
| --- | --- | --- |
| Terrier | Dog | Burst +2. Perk: first Shortcut of each Run gains double ground. |
| Greyhound | Dog | Lungs +2. Perk: +1 Streak Shield each Run. |
| Coral BMX | Bike | Burst +3, Grit +1 |
| Alley Cruiser | Bike | Grit +3, Nose +1 |
| Paper Fixie | Bike | Lungs +2, Hustle +2 |
| Visor Cap | Head | Nose +1 |
| Neon Goggles | Head | Burst +1 |
| Red Bandana | Neck | Grit +1 |
| Bell Collar | Neck | Hustle +1 |
| Cyan Streak | Trail | Lungs +1 |
| Spark Trail | Trail | Burst +1 |

Unlockable Dogs: Corgi (Nose; first Pass of a Run raised one Grade), Husky (Grit; Boss Rep ×1.5), Dalmatian (Hustle; Chain Rep ×2), Whippet (Lungs; +1 Shortcut against the Boss). Names, perks and art are proposals. The art follows the Neon Alley rig layering (separate head, ears, body, accessory, frame, wheels).

### Catalog size for v1

Each tier 1–5 has **2 Bikes and 2 Accessories per slot (8 items)**, for 40 unlockable items. There are also **4 unlockable Dogs**. That gives more than enough to fill 1-of-3 Offers. The builder may cut to 6 items per tier (2 Bikes and 4 Accessories) if art production limits it.

## Rep

Rep is calculated at the end of each Ride, shown on the end-of-Ride summary and added to the lifetime total.

**1. Challenge Rep**, for each Challenge, by Reward Grade:

| Grey (loss) | Cyan | Magenta | Gold |
| --- | --- | --- | --- |
| 10 | 25 | 50 | 100 |

Each Challenge's Rep is multiplied by the **Streak multiplier** at that moment: 1 + 0.1 × current Streak, capped at 2.0. This is how successful Challenges "modify" points during a Ride: each Pass makes the next one worth more, and a loss resets the multiplier (unless a Shield absorbs it).

**2. Riding Rep:** 2 Rep for each minute ridden, including Forfeits and Ramp Tests. The training always counts.

**3. Boss Rep:** 200 × Depth for a Boss win (a Pass plus a race win). This rewards pushing deeper.

**4. Chain Rep:** the first qualifying Ride of a calendar day earns 25 × Chain length, capped at 250 (Chain 10+).

**5. Hustle** multiplies the sum of items 1–4.

A typical 60-minute Threshold Ride (5 Challenges, mostly Cyan and Magenta, Chain 3) earns about **450–550 Rep**.

**Farming check:** Riding Rep is linear in time, and Challenge count grows with duration. A 20-minute Ride earns roughly a third of a 60-minute one, so short Rides are never the better deal.

## Chain (daily streak)

- A **qualifying Ride** has at least 20 minutes ridden, or is a completed Ramp Test. A Forfeit counts if it reaches 20 minutes.
- Days use the device's local calendar date at Ride start.
- Riding on a new day adds 1 to the Chain. A second Ride on the same day adds nothing more.
- **One rest day never breaks the Chain.** The Chain resets to 0 only after **2 consecutive days** with no qualifying Ride. Example: ride Mon, rest Tue, ride Wed → Chain 2. Ride Mon, rest Tue and Wed → Chain resets.
- The home screen shows the current Chain and the date it breaks if the rider doesn't ride.

## Club Ranks

Rep needed to reach Rank r: **250 × r × (r − 1)**.

| Rank | Rep | Offer pool | ≈ Rides at 500 Rep each |
| --- | --- | --- | --- |
| 1 | 0 | Starter selection | 0 |
| 2 | 500 | Tier 1 | 1 |
| 5 | 5,000 | Tier 2, **Dog Offer** | 10 |
| 10 | 22,500 | Tier 3, **Dog Offer** | 45 |
| 15 | 52,500 | Tier 4, **Dog Offer** | 105 |
| 20 | 95,000 | Tier 5, **Dog Offer** | 190 |
| 20+ | every +15,000 | Any unowned item | — |

At three Rides a week, Rank 10 takes about 15 weeks and Rank 20 about 15 months. Rank names fit the bike-club story and are proposals, for example: Stray, Scrapper, Runner, Racer, Sprinter … Top Dog, Legend.

### Offers

- Each Rank grants one Offer of 3 unowned items from that Rank's tier pool, plus unowned items from lower tiers.
- Ranks 5, 10, 15 and 20 offer 3 Dogs instead (or every remaining Dog, if fewer than 3).
- An Offer includes at least one item for the slot the rider has the fewest owned items in, so every slot keeps growing.
- Items not picked go back into the pool.
- Offers are generated with a seed, so the same state always produces the same Offer.
- Offers are presented on the end-of-Ride summary, off the bike. The rider can choose "decide later". Pending Offers wait in the Kennel and never expire. A Ride that crosses two Ranks grants two Offers.
- After Rank 20, Legend Offers draw from every unowned item. When nothing is left, Ranks continue as a number with no Offer.

## Bones (changed)

Bones are now **Run-scoped**. They start at 0 each Run (or more, through a Dog perk), are earned from Rewards and are spent in Shops on Upgrades. At Ride end they are discarded (shown as "spent or lost" on the summary). They no longer buy Dogs or cosmetics.

## Screens

- **Kennel / Rig builder:** Dog, Bike and three Accessory slots. Each slot opens a list of owned items with a stat diff against what is equipped. A stat panel shows the five stats as 0–10 bars with each effect in plain words (for example "Lungs 8 · 3 Shortcuts per Challenge"). Pending Offers appear here.
- **Ride setup:** shows the equipped Rig with a "change" link. This replaces PRD story 14's Dog-only pick.
- **End-of-Ride summary:** Rep breakdown (Challenges × multiplier, minutes, Boss, Chain, Hustle), lifetime Rep bar to the next Rank, Chain status, then any Offer.
- **Home:** Rank, Rep progress, Chain with break date.

## Modules

These follow the PRD's pattern: pure TypeScript with no React, Skia or BLE dependencies.

1. **Catalog** (data). Every Dog, Bike and Accessory: id, slot, tier, stats, perk, art reference. Validated against the tier budgets at load or in a test.
2. **Rig Stats** (pure). Rig + Catalog → clamped stats → derived effects (Shortcuts per Challenge, Burst multiplier, Shields, Nose chance, Hustle multiplier).
3. **Rep Calculator** (pure). Ride result (Challenge Grades in order, Streak and Shield events, minutes ridden, Boss win and Depth, qualifying flag), current Chain and Hustle → Rep breakdown.
4. **Chain Tracker** (pure). Previous Chain state + Ride date + qualifying flag → new Chain state. Separate query: "breaks on" date.
5. **Club Progress** (pure). Lifetime Rep before and after → Ranks crossed → Offers (seeded, using inventory and Catalog).
6. **Existing modules gain inputs:** Ride Engine takes Shortcuts per Challenge and Burst from Rig Stats. Run Ledger takes Shields and Nose, and Bones become Run-scoped. Run Generator uses Nose for Shop and Event option quality. Progression Store stores Rep, Rank, Chain, owned items, equipped Rig and pending Offers, and applies Rep, Chain and Offers atomically at Ride end.

## Testing

Following the PRD testing policy and the `write-good-tests` skill: test the logic and the seams, not static UI.

- **ADR 0001 invariant (most important):** the same Plan and telemetry give identical ERG targets and an identical Pass/loss result with an empty Rig and a maxed Rig.
- Race win requires a Pass, even with Burst at 10.
- Rig Stats: clamping at 0 and 10, effect thresholds (Lungs 7 → 3 charges and 8 → 4; Grit 4 → 0 Shields and 5 → 1).
- Rep Calculator: Streak multiplier cap, Shield keeps the Streak without raising it, loss resets the multiplier, Forfeit keeps Challenge and Riding Rep, Hustle applied to the total.
- Chain Tracker: one rest day keeps the Chain, two reset it, two Rides on one day count once, short Rides don't qualify.
- Club Progress: threshold formula, a Ride crossing two Ranks, Dog Offers at 5/10/15/20, no owned items offered, slot-coverage rule, same seed gives the same Offer, exhausted pool.
- Catalog: every item fits its tier budget.

## PRD and glossary changes (made when this design is approved)

- Story 14: pick a Rig, not just a Dog.
- Story 39: Rewards include Upgrades, Bones (Run-scoped) and Rep. "Dog unlock progress" becomes Club Ranks.
- Story 55: Dogs and Accessories come from Club Rank Offers, not Bones.
- Story 57: replaced. "Rig stats change only race, Shortcut, Streak, Reward-luck and Rep mechanics. They never change the Plan or Compliance."
- New user stories for the Rig builder, Rep, Chain and Offers.
- "One currency, Bones" becomes "Bones are spent within a Run; Rep is the lifetime measure."
- Glossary: add Rig, Bike, Accessory, Stat, Rep, Chain, Club Rank, Offer. Redefine Bones. The Dog entry notes stats and a perk.

## Calls made without the user (check these)

1. The five stat names and effects, and every number above.
2. The Chain survives one rest day and breaks after two (training-safety reasoning).
3. A race win requires a Pass.
4. Losses earn a little Rep (10 per Grey Reward).
5. Accessories absorb the PRD's cosmetics. There is no separate cosmetic-only category in v1.
6. Rank thresholds follow 250·r·(r−1), with Dog Offers every 5 Ranks.

## Left to the builder

- Item names, perks beyond the starters, art.
- Exact layout of the Kennel and summary screens within the design system.
- Rival and Boss tuning against Rig stats at each Depth (all tuning constants in one place, per the PRD).
- Rank names.

## Demo build (2026-12-18)

What is playable now (`npx expo start --web`, or the static build in `dist/`):

- **Home:** Rank, Rep bar, Chain with its "ride by" date, Depth, Rig preview, and demo controls (next day, skip 2 days, +5,000 Rep, reset).
- **Home and Kennel:** the Rig rides live on rollers in the club garage (Unity). Drag to turn it, tap for the Dog's signature move. In the Kennel, tapping an owned item puts it on at once and shows the stat changes; locked items can be tried on and say which Rank they unlock from; Offers can be tried on before choosing.
- **Ride:** a Threshold Run of 3, 5 or 7 Challenges, with the Boss last. Hold PEDAL (or Space) to track the ERG target. When a Shortcut sign appears, tap it (or press S / Enter) to ride +10% for 20–30 s. Each Challenge runs 60 s and stands in for 8 minutes, so at most two Shortcuts fit; Lungs above 4 matters only in real-length Challenges. Recovery shows the Grade, Streak and Shields.
- **Summary:** per-Challenge Grades, a Rep breakdown, Rank-ups and Offers.

Stand-ins, not the real thing: `src/game/challengeSim.ts` replaces the Ride Engine, Simulated Trainer and Compliance Judge. There is no Map branching, Shops, Upgrades or Events yet, so Bones do not appear. Every Dog, Bike, Head and Neck item has a 3D model and a picture, and every Trail has its own effect.

Rival pace (in `src/app/ridePlan.ts`) is tuned so starter Rigs beat the Boss through about Depth 3, while Tier 3 Rigs go further. Checked with a scripted perfect rider.
