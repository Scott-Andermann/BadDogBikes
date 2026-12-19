# GPS Routes: ride a real road, with hills and Speed Traps

## Intent

Scott wants to point a script or skill at a GPS track and get a new track for the app. Decided by Scott:

- Imported tracks have no Shortcuts, have hills, and are world accurate.
- Sharp corners have Speed Traps: slow to a set speed or take a time penalty. In the braking zone trainer resistance is maxed to slow the rider; once the target speed is reached, resistance returns to normal.
- The route decides the effort: ride start to finish, and finish time is the score. No Plan, no watt targets.
- Overly long GPS tracks are blocked before anything is built.
- A script does the work; a small skill runs it and checks the result. Build the importer, then the Route Ride, then Speed Traps.

Everything marked *(call)* below is the builder's choice, made while Scott was away.

## Goals

1. `python3 scripts/import-route.py ride.gpx --name "Box Hill"` produces a track that Unity draws and the app can start, with no hand-edited code.
2. The road has the route's true shape and elevation at 1:1 scale.
3. Riding feels physical: climbs are slow, descents fast, sharp corners need braking.

Non-goals: real buildings or satellite terrain; importing inside the app; FIT/TCX files; Rivals, ghosts or Upgrades on a Route Ride; a real trainer connection (it lives on other branches); changing the Furnace or Blue Hour tracks.

Anti-goals: shrinking a route to fit; a route that silently loses part of its road; a track that looks fine in a preview but sinks the Dog into the ground; leaking where the rider lives.

## Approaches

1. **Script plus a small skill (picked by Scott).** Python cleans the file, Blender builds the model, the skill checks and wires it. Repeatable and reuses the track kit; each new track needs a Unity rebuild.
2. Unity builds roads at runtime from a data file. No rebuild per track, but much more Unity work and rewritten scenery code.
3. Claude designs scenery per route. Best looking, but slow and different every time.

## Part 1: Importer

### Input rules

| Case | Behavior |
| --- | --- |
| Not GPX, unreadable XML, a `DOCTYPE`, or over 50 MB | Stop with one plain sentence. For `.fit`/`.tcx`, say to export GPX. |
| No elevation on any point, or on more than 5% of points | Stop: hills need elevation. Never look it up online, because that would send the rider's location out. Gaps under 5% are interpolated. |
| Length over **20 km** (after `--from-km`/`--to-km`) | Stop before Blender, name the length and the limit, and show a `--from-km X --to-km Y` example. |
| Length under 0.5 km | Stop. Limits apply to the recorded line; smoothing may shorten a 0.5 km route by up to 5% without refusing it. *(call)* |
| A gap over 60 m between recorded segments or over 200 m within a segment | Keep the longest unbroken stretch and print what was dropped. *(call)* Planned routes (`rte`) may have sparse points, so holes are fine there. |
| Slug already exists | Stop unless `--replace`. |

The whole file is never copied into the repo. Outputs hold meters from the start point only: no latitude, longitude, timestamps or source path. The README for the skill says that a route starting at home should be trimmed with `--from-km`, since its shape is still recognizable. *(call)*

### Geometry

- Project to local meters, remove duplicates and single-point spikes, resample every 2 m, smooth position (about 6 m) and elevation (about 30 m) to remove GPS noise. *(call)*
- Keep true slopes. Anything steeper than 25% after smoothing is treated as bad data, limited to 25% and reported. *(call)* The trainer simulates at most 15% (`sim.maxSlope`); the road and the speed still use the true slope.
- All routes run one way, start to finish, including loops. The path is open.
- **Roads ridden twice** (out-and-back, laps, crossings): GPS puts the second pass a few meters off the first. Where a later stretch runs within 12 m of an earlier one, parallel or opposite, and within 5 m of height, it moves onto the earlier line, blending over 40 m, and the road is drawn once. At a crossing within 5 m of height, only the height is matched. Larger height differences are bridges and stay separate. Position always comes from distance, so two passes over one road never get confused. *(call)*
- Climb is the sum of all rises on the final line, after smoothing and limiting.
- All distances are 3D meters along the final line. Unity measures the path the same way, so the app and Unity agree.

### World

- Road, curbs, distance grid and scenery in the Blue Hour look (night town, trees, lamps; no harbor, since a hilly road has no sea level). One look for now. *(call)*
- Ground follows the road and is never above any part of it, including at switchbacks and beside stacked roads.
- A start gate, a finish gate, and a Speed Trap set at each sharp corner: painted chevrons through the braking zone and a lit board with the target speed.
- The same 260,000-triangle limit as today. Scenery thins out as routes get longer.

### Outputs

- `assets/source/route-<slug>/v1/`: `route.json` (cleaned line, the repeatable source), `meta.json`, `preview.png`, `profile.png` (a close, low-angle view of the steepest part).
- `assets/runtime/route-<slug>/v1/`: `track.fbx`, `sky.fbx`, `racing-line.json`, `layout.json`.
- `assets/runtime/routes.json`: the list of routes. Unity's ArtSync reads it, and `src/race/routes.generated.ts` is written from it.

A synthetic demo route, **Hairpin Hill** (about 4 km, a climb, a fast descent with hairpins, GPS-style noise), ships with the app, named as made up. *(call)* It proves the whole path before Scott imports a real ride.

### Skill

`.claude/skills/import-route/SKILL.md`: run the script, look at both previews, sync Unity, run its tests, take a screenshot, rebuild the web player if there is one, and report length, climb, traps and warnings.

## Part 2: Route Ride

- Home gets a **Routes** panel: name, km, climb, best time, and a Ride button per route.
- **Speed is physical:** power, total mass, slope, rolling and air resistance, with momentum. It is `m·dv/dt = P·η/v − m·g·sinθ − Crr·m·g·cosθ − ½·ρ·CdA·v²`. Values: η 0.97, Crr 0.005, ρ 1.225, CdA 0.32, bike 8 kg. Speed stays between 0 and 80 km/h, starts at 0, and the power term divides by at least 0.35 m/s and acceleration tops out at 2.5 m/s² so a standing start works on steep climbs. *(call)* The TypeScript simulation owns distance, speed and time; Unity only draws the distance it is sent. Rider weight is a profile setting, 75 kg by default, 35–180.
- No warm-up, Plan, Challenges, Recovery, Rival, Shortcuts or Upgrades. Quitting is a Forfeit: riding and Chain Rep are kept, with no finish or best time.
- HUD: speed, watts, slope, distance left, elapsed time including penalties.
- Finish time = riding time + time penalties. The best finish time per route is saved.
- Rep *(call)*: the usual 2 per minute, Chain and Hustle, plus for finishing 5 per km and 0.5 per meter climbed, and 50 for beating an earlier best (not for a first finish). A Forfeit gets none of the finishing Rep. Best times include penalties.
- Simulated rider: PEDAL rides 75% FTP, PUSH 115% while the legs last, and letting go coasts at 0 W, which is how the demo rider brakes. An "×5" demo button fast-forwards, and drops to ×1 from 5 s before a braking zone until the corner's end. *(call)*

## Part 3: Speed Traps

**Where:** a corner is an unbroken stretch where the line's radius, measured over 12 m, is 60 m or less. It starts and ends at that stretch's ends, and its radius is the tightest one in it. It gets a trap if it turns at least 45° and has a safe speed of 40 km/h or less, where safe speed = √(3.4 m/s² × radius), rounded down to a whole km/h, never under 12. Two corners become one trap with the lower speed if they are less than 30 m apart, or if the road between them is too short to slow from the first target to the second. Corners approached up a climb steeper than 4% get none, since nobody arrives fast. *(call)*

**Braking zone:** ends where the corner starts. Its length is enough to slow from the fastest likely approach (45 km/h, plus 5 per 1% of descent, at most 80) at 1.0 m/s², plus 1.5 s. It is cut short by the previous corner's end. *(call)*

**What happens:**

```
 approach      braking zone                         corner
 "BRAKE 28" →  resistance ramps to max over 1.5 s → speed ≤ 28: CLEARED, resistance back to normal
                                                  → still over 28 at the corner: BUSTED, time penalty
```

- A trap judges once. After CLEARED it never brakes or penalizes again on that pass, even if the rider speeds up. A rider already at or under the target when entering is cleared without feeling any resistance.
- Easing off is what slows the Dog. In the zone, above target speed, an extra deceleration of `level × (1.8 m/s² + g × downhill slope) × (1 − watts / (50% FTP))` applies, never below 0. The downhill part cancels gravity, so every trap can be cleared by coasting, however steep the descent. `level` is the 1.5 s ramp. Coasting brakes fully; pushing on at half of FTP or more cancels it. *(call)* Without this, max resistance would raise watts and make the Dog faster.
- Penalty: 2 s plus 0.5 s per km/h over, at most 10 s, with 1 km/h of tolerance. *(call)*
- Resistance is one pure function's output: simulate a slope, or brake at level 0–1. The Trainer Link can send it later. Brake level drops to 0 the moment the trap is judged.
- The ride screen shows the target speed and a clear result. Color is never the only signal.

## Constraints

- [ADR 0001](../../adr/0001-game-never-compromises-the-workout.md) protects the Plan. A Route Ride has no Plan, so a new ADR 0007 records that Route Rides and Speed Traps sit outside it.
- Glossary: add Route, Route Ride, Speed Trap, Braking Zone, Time Penalty, and note them under Ride and Run.
- Existing Regions, saves and tests keep working. Old saves load with default weight and no best times.
- No new npm or Python packages. The geometry code runs and is tested without Blender.

## Left to the builder

Scenery details, HUD layout within the design system, mesh density, file splits inside the named folders.
