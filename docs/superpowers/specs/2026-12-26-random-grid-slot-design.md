# Random grid slot

**Intent.** The player starts each Race in a random grid slot, not always the first.

**Goals.** Every slot, the front included, is equally likely. It works on Region tracks and on GPS Routes, narrow ones included.

**Non-goals.** No setting to turn it off, no weighting toward the back, no change to the warm-up, to Route Rides or to which rivals are picked.

**Constraints.** The slot comes from the Race seed, so a fixed seed replays the same grid with the same rivals. The rider stays at index 0 of `racers`.

**Approaches.**
- Swap the rider's grid slot with a random one when the Race is created. Picked: drafting, positions and the scene all follow from it.
- Reorder only what is drawn. Rejected: drafting and standings would disagree with the screen.

**Design.** In `createRace`, draw a slot from 0 to `fieldSize - 1` after the rivals are picked. The rider takes that slot and the rival who would have had it takes slot 0. `createRouteRace`'s single-file grid for narrow roads keeps the same order.

**Accepted side effect.** A rider starting further back rides more on the first Lap: up to 31 m from the back of a ten-rider single-file grid. It counts in that Lap's time, so it matters for records in one-lap Races.
