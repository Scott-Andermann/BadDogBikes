# Race traits

Status: approved 2026-12-20. Replaces the Stats part of [the Rig and Rep design](2026-12-18-rig-rep-progression-design.md). Bound by ADR 0001 (Plan), 0007 (Speed Traps) and 0008 (Races).

## Intent

Progression should change how a Race rides, in terms a cyclist already knows. Six race traits replace Burst, Lungs, Grit, Nose and Hustle. Which Dog, Bike and gear to ride is a real trade-off.

## Scope

- Traits apply in Races only, to the rider and the rivals. Route Rides keep today's numbers, so their best times stay comparable.
- Challenge Rides get no stats from a Rig. They keep the signature move's perk and the Upgrades picked during a Run.
- Rivals ride on gear too (below). The user is reworking how they race separately.
- Rep, Club Ranks and Offers stay, without the Hustle multiplier.

## Traits

Levels run from 0 to 10, and each step is equal. All numbers live in `src/progression/tuning.ts`.

| Trait | Level 0 | Level 10 |
| --- | --- | --- |
| Cornering: corner speed over the posted target | +0% | +10% |
| Braking: slope the trainer simulates | 10% | 15% |
| Cards: seconds above FTP per card | 60 s | 40 s |
| Aerodynamics: air drag | 100% | 90% |
| Drafting: drag saved behind one rider / a line | 30% / 38% | 36% / 45% |
| Aero wake: draft left for riders behind | 100% | 60% |

- Cornering raises the rider's own target. On-screen cues, the arch over the road and the Time Penalty all use the raised number.
- Braking sets the simulated slope and the Dog's slowing together, so the two keep matching. Slowing is 0.29 + 4.73 × slope in m/s² (from ADR 0007's coasting figure to its 15% one): about 0.76 at 10% and 1.0 at 15%. The braking point and stop cue move with it. The trainer gets the steeper of the brake and the road.
- Slipstream still multiplies the draft, with total savings capped at 60%. Aero Tuck's halved wake multiplies with Aero wake.

## Trade-offs

- Every rider starts at level 3 in each trait. Without this, a penalty on a trait already at 0 would cost nothing.
- Starter items have no stats at all: stats are earned by riding.
- Dogs have no stats and no perks, and all are there from the start. Nobody is penalized for riding as their own Dog.
- Bikes go from +4/−1 at Tier 1 to +13/−3 at Tier 5; accessories from +2 to +6/−2. `tierBudgets` has every step.
- More than one trait can reach 10. The game is single-player: gear is how a rider answers harder rivals, in the way that suits their legs. Penalties still make every Rig weak somewhere.
- Items may share the same stats, so looks can differ without a cost.
- Bikes follow types: aero bikes lose Cornering or Braking, agile bikes lose Aerodynamics, and pack bikes trade Aero wake for Drafting.
- Item ids, names, art and tiers stay. Saved profiles hold only ids, so stats need no migration.

## Rival gear

Rivals wear real items, with the same stats the rider would get (`src/racing/rivalGear.ts`). What they wear follows the rider's Club Rank: starter gear at Rank 1, then one more piece each Rank, from the tiers that Rank unlocks. From Rank 5 they always have a full set. Each style picks gear that suits it: the attacker Aero and Aero wake, the engine Aero and Cornering, the sitter Drafting. NPCs play no cards, so they never look for Cards. Their Bike and hat show in the scene.

## Signature moves

Moves replace Dogs as what riders unlock. A move is its own Rig slot, and any Dog can do any of them. Alley Backflip and Ghost Sprint are there from the start; the other ten come as prizes where Dogs used to (every fifth Rank and the FTP test bonus). Each move keeps the Challenge Ride perk of the Dog it came from. Old saves keep the moves of the Dogs they had unlocked, and waiting Dog Offers become move Offers.

## Approaches

- **Race traits only (chosen by the user).** One set of stats to learn. Challenge Rides lose Rig bonuses.
- Race traits on gear, with Challenge effects left to Dogs and Upgrades: recommended at first, not chosen.
- A Challenge effect for every trait: rejected because the effects would feel made up.

## Left to the builder

- Exact points per item, within the budgets above. `budgetProblems` checks them.
- Colors and labels for six stat bars in the Kennel.
- Tests for trait math, braking and cornering in a Race, the steep-climb case and the Slipstream cap.
- Updates to the glossary, PRD and ADR 0007.
