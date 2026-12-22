---
name: import-route
description: Turn a local GPX file into a Bad Dog Bikes Route when asked to import a GPX, make a track from a ride, or replace a Route. Checks distance and elevation, builds the hilly track and Speed Traps, then syncs and verifies it in Unity.
---

# Import a Route

To start from a GPS link, or to add corner smoothing and scenery, use [build-track](../build-track/SKILL.md), which calls this.

Run from the Bad Dog Bikes repo root. The Python script reads the GPX locally. Keep the original GPX outside the repo. The generated files omit GPS coordinates and timestamps, but the road shape may still reveal a home or other private stop.

## Check the route

```sh
python3 scripts/import-route.py "/path/to/ride.gpx" --name "Route Name" --check
```

Expect distance, climb, steepest grade and the Speed Trap targets. A Route needs elevation data and can cover up to 20 km. To select a section of a longer file or cut out a private start or finish, append `--from-km 3 --to-km 19` to both commands. Review any warnings about gaps or elevation with the user before building. If the start or finish appears to be a home, confirm the intended section before building.

`too steep for a trainer` means a hill is over 15%, stays over 8% for more than 150 m, or averages over 8% for 300 m. Redraw a made-up track until the warning is gone. For a real ride, show the user the warning and ask. If they keep the hills, add the Route's ID to `steepOnPurpose` in `src/race/layouts.test.ts`, or that test fails.

Roads are 12 m wide. For a narrow track, append `--width` in meters (3 to 12) to both commands; 3.2 fits two bikes side by side, or three handlebar to handlebar. Stretches closer together than the width become one road, so a twisty trail needs its real width. Sizzle uses `--width 3.2`; pass it again with `--replace`.

A Route that ends within 40 m of its start becomes a loop: its ends are joined, the app offers a number of laps, and a checkered banner hangs over the line. If the start is in a corner, the line moves to the road just before it. `--check` prints `loop` when this happens.

## Build and inspect

```sh
python3 scripts/import-route.py "/path/to/ride.gpx" --name "Route Name"
```

Set `BLENDER` to the executable path if Blender is installed somewhere the script cannot find. Use `--replace` when the user wants to rebuild the existing Route with that ID. The output gives the ID to use in Unity.

Open `assets/source/route-<slug>/v1/preview.png` and `profile.png`. In the overhead view, look for breaks in the road around crossings and turnarounds. In the close view, check that the road and scenery follow the hill. A synthetic demo called Hairpin Hill is included as a reference.

Use [the Unity build commands](../../../docs/unity-build.md) to sync the art, run the EditMode tests and build the Mac preview. Take screenshots with `-raceTrack route-<slug> -raceShots <dir>` and inspect the rider, road and any Speed Trap board at ride height. Rebuild the web player if the project already has one. Report the Route ID, distance, climb, Speed Trap targets, any data warnings and the checks that ran.

## Remove a Route

Use the exact ID from `assets/runtime/routes.json` when the user asks to remove that Route.

```sh
python3 scripts/import-route.py --remove route-example
```

This deletes the generated source and runtime files and the scenery settings for the ID, and updates the app catalog. Sync Unity again to remove its copy. Rebuild any player that included the Route.
