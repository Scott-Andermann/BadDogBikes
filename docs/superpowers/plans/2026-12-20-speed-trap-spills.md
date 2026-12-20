# Speed Trap Spills: plan

**Spec:** [2026-12-20-speed-trap-spills-design.md](../specs/2026-12-20-speed-trap-spills-design.md)

**Architecture:** `src/route/spill.ts` owns what a Spill is and how it moves a rider. `judgeTraps` starts one, and both simulations step it. Frames carry its kind and age; Unity only draws the pose.

- [x] **1. Simulation.** `spillFor(overKmh, kmh, targetKmh)` and `stepSpill(spill, idle, dt)`; `TrapState.spill`; Route Rides and Races step it; penalties removed. Tests: each tier, repair pauses while pedaling, speeding never beats braking on any Route, finish order is road order, nobody is held up by a rider who is down.
- [x] **2. Trainer.** `steer(..., down)` sends a flat road. Test: Autopilot resumes with its old watts.
- [x] **3. Screens.** Repair block, banners, call-outs, summaries without penalties. Tests: text for each state.
- [x] **4. Unity.** `SpillMoves.cs` poses, frame fields, riders who are down at the roadside, `-raceSpill` preview. Tests: poses start and end at rest, age survives interpolation.
- [x] **5. Docs.** Glossary, ADR 0007, build notes.

**Review focus:** two corners close together during one Spill; a Spill across the finish line; Autopilot played while down; an app older or newer than the Unity build; a rider who never stops pedaling.
