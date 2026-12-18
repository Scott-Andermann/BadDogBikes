# Furnace District · Slag Bridge

Ride east from the checkerboard gantry at (-38, 0) through the orange-banded tunnel (x = 0–42). Both routes share this straight. Coordinates and radii are in metres.

1. **Slag bend** turns left 90° on a 43 m radius from (65, 0) to (108, 43). The conveyor crosses the northbound road at y = 64.
2. **Rail yard** turns left 90° on a 25 m radius onto the westbound straight at y = 94. Ore cars run alongside to the north.
3. **Warehouse entry** turns left 60° at (26, 94), radius 24 m.
4. **Stack exit** turns right 60° after an 11.55 m diagonal, radius 24 m. The road straightens at y = 60 above the western chimney cluster.
5. **Foundry approach** turns left 90° at (-55, 60), radius 27 m, heading south beside the foundry.
6. **Furnace return** turns left 90° at (-82, 27), radius 27 m. The glowing mouth at (-61, 19) faces the return to the gantry.

## Route comparison

Between (55, 0) and (108, 53), the main road covers **87.54 m** including 10 m either side of turn 1. The bridge covers **77.55 m** including elevation. That saves **9.99 m**. The full laps measure **496.10 m** and **486.11 m** respectively. The script sums the rendered road centreline with 64 segments per bend and samples the bridge in 300 three-dimensional segments.

The 6.6 m bridge rises 9 m with a sinusoidal grade peaking at 38%. Striped arms, drips and warning diamonds mark the split. Green is reserved for the bubbling sludge across the crest. Cyan edges distinguish the bridge from the 12 m orange-lined road. Workbench flat colours and outlines carry the lighting treatment from v1.

The approach camera sits 6 m back and 2.5 m above the straight. The uphill view rises to 3.35 m above the local deck to reveal the sludge beyond the rider.

Regenerate all three 1600 × 1000 PNGs from this directory with `/Applications/Blender.app/Contents/MacOS/Blender --background --python concept.py`.
