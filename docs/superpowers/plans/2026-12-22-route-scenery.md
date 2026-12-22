# Route Scenery and build-track Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Themed scenery for any Route from a settings file, a race-night look for Crit, and a skill that builds new tracks.

**Architecture:** `SizzleScenery.cs` becomes `RouteScenery.cs` (shared placement, settings, lifecycle) plus one class per theme. Settings live in `assets/scenery/<route-id>.json` and `ArtSync` copies them beside each Route. The importer leaves pine trees out of an in-town model.

**Tech Stack:** Unity 6 (6000.7.1f1) C#, Python 3.9 standard library, Blender.

**Spec:** `docs/superpowers/specs/2026-12-22-route-scenery-design.md`

## Global Constraints

- Sizzle must not change: same posts, trees, landmarks and captures.
- Overhead objects are at least 5.6 m above the road. Nothing enters the camera's path or hides a Speed Trap sign or banner.
- Landmarks stay out of Braking Zones (`brakeMeters`..`cornerMeters`).
- No real brands, names or text on anything.
- Crit's added scenery stays under 100,000 triangles.
- Python must run on 3.9. No new packages.
- The repo holds no GPS coordinates or GPX files.

## Review Focus

- A Route with no settings file (Hairpin Hill) must look and ride as before.
- A settings file with an unknown theme or landmark type, or bad JSON, must leave the ride playable.
- Hairpins: barriers must not cross the road.
- Reduce Motion switched mid-ride hides and restores the barriers.
- `import-route.py --replace` keeps the settings; `--remove` deletes them.

---

### Task 1: Shared scenery system, Sizzle unchanged

**Files:**
- Create: `unity/BadDogRace/Assets/Race/RouteScenery.cs`, `SceneryTheme.cs`, `WoodsTheme.cs`, `assets/scenery/route-sizzle.json`
- Delete: `Assets/Race/SizzleScenery.cs`
- Modify: `Assets/Race/RaceDirector.cs`, `Assets/Editor/ArtSync.cs`, `Assets/Tests/EditMode/RideExcitementTests.cs`

**Interfaces:**
- `static RouteScenery RouteScenery.Build(RaceTrack track, string settingsJson, string layoutJson, Transform parent, float spacing)`: null when there are no settings or the theme is unknown (logs a warning).
- `void RouteScenery.Step(float meters, bool reducedMotion)`
- `static float[] JointMeters(RaceTrack, float spacing)`, `static Pose[] Roadside(RaceTrack, float spacing, float fromEdge)`
- `[Serializable] class Landmark { public string type; public float atMeters, fromMeters, toMeters; }` (`atMeters` sets both ends)
- `abstract class SceneryTheme { bool Knows(string type); void Dress(RouteScenery s, float spacing); }`

- [ ] Before touching code, capture Sizzle: `-raceTrack route-sizzle -raceClip 35 -raceSpeed 4`, and the same at `-raceSpeed 12`, into scratch `before/`. Record tree and post counts with positions from the current code.
- [ ] Point the existing tests at `RouteScenery`/`WoodsTheme` with Sizzle's real settings file, unchanged in what they assert.
- [ ] Add test `EverySettingsFileNamesRealThingsAndStaysOutOfBrakingZones`: for each `Resources/Tracks/*/scenery.json`, theme known, each type known, `0 <= from <= to <= lap`, and no overlap with any `brakeMeters..cornerMeters`.
- [ ] Add test `ARouteWithoutSettingsOrWithAnUnknownThemeHasNoScenery`: `Build(track, null, ...)` and `Build(track, "{\"theme\":\"nope\"}", ...)` return null.
- [ ] Move the code. Tree exclusion is `meters < 4` or within 6 m of a landmark range, with ranges joined when the padded gap is under 8 m. Sizzle crowd is 1450..1468, arch 1132, canopy 1150..1222, tunnel 452..486.
- [ ] `ArtSync` copies `assets/scenery/<id>.json` to `Tracks/<id>/scenery.json`, deleting a stale copy.
- [ ] `RaceDirector` gates camera, effort, wind and dust on `scenery != null`, not the track's name.
- [ ] Run Unity EditMode tests (all pass), capture `after/`, compare with `before/` and the recorded positions. Commit.

### Task 2: In-town models

**Files:**
- Modify: `scripts/import-route.py`, `assets/source/route-kit/route_world.py`, `test_import_route.py`

**Interfaces:**
- `route.json` gets `"inTown": true` when `assets/scenery/<id>.json` has theme `race-night`.

- [ ] Tests: `test_in_town_theme_reaches_the_model` (fake Blender; `route.json["inTown"]` is true with a race-night file, false without), `test_replace_keeps_scenery_settings_and_remove_deletes_them`.
- [ ] See them fail, implement. In `add_scenery`, `inTown` makes every placement a building; lamps unchanged.
- [ ] `python3 -m unittest discover -s assets/source/route-kit` passes apart from the known 3.9 `zip(strict=True)` error. Commit.

### Task 3: Race-night theme and Crit

**Files:**
- Create: `Assets/Race/RaceNightTheme.cs`, `assets/scenery/route-crit.json`
- Modify: `assets/source/route-crit/`, `assets/runtime/route-crit/` (rebuilt), tests

**Interfaces:**
- Theme name `race-night`; landmark types `grandstand`, `arch`, `footbridge`, `floodlight`.
- Motion group `barriers` (hidden by Reduce Motion).

- [ ] Tests on Crit's real track: `BarriersLineTheWholeLapAndNeverStandOnTheRoad`, `RaceNightLeavesRoomForRidersAndTheCamera` (no vertex 0.5–5.1 m above the road within half width), `ShopfrontsKeepSpeedTrapSignsInView` (none within 32 m before a corner), `RaceNightStaysWithinItsTriangleBudget` (< 100,000), `ReduceMotionHidesTheBarriersAndBringsThemBack`.
- [ ] Build the theme: barriers 0.9 m high, 2 m segments, 0.25 m outside the edge; bulb strings every 24 m above 5.6 m, none within 32 m before a corner; shopfronts in stretches; grandstands with Dog fans shown within 90 m; neon arch; text-free footbridge; floodlight towers.
- [ ] Settings: arch 400, footbridge 900, grandstand 1570–1620 and 1760–1830, floodlights at three corners.
- [ ] Rebuild: `import-route.py ~/Downloads/rock-hill-crit-smooth.gpx --name "Crit" --replace`. `layout.json` and `racing-line.json` must show no diff.
- [ ] Sync, test, build Mac, take ride-height screenshots and a Reduce Motion capture, inspect and tune. Commit.

### Task 4: Smoothing script and build-track skill

**Files:**
- Create: `scripts/smooth-gpx.py`, `assets/source/route-kit/test_smooth_gpx.py`, `.claude/skills/build-track/SKILL.md`
- Modify: `.claude/skills/import-route/SKILL.md`, `docs/unity-build.md`, `GLOSSARY.md`

**Interfaces:**
- `python3 scripts/smooth-gpx.py INPUT OUTPUT [--sigma 4]`: INPUT is a GPX or a Ride with GPS route JSON. Prints farthest drift and Speed Trap counts before and after. Refuses an existing OUTPUT, or one inside the repo.

- [ ] Tests: `test_loop_stays_closed_and_near_the_recorded_points` (drift < 2 m), `test_open_route_keeps_its_ends`, `test_a_file_without_elevation_is_refused`, `test_output_inside_the_repo_is_refused`, `test_hostile_json_is_refused` (non-numeric and out-of-range coordinates).
- [ ] Security requirements (from review), tested where they are logic: apply `MAX_FILE`; finite in-range latitude, longitude and elevation; cap length at `MAX_KM` before resampling; catch `RecursionError`; write only latitude, longitude and elevation; refuse an output under any folder holding `.git`, and create it with mode `x`; add `*.gpx` to `.gitignore`; synthetic fixtures only.
- [ ] Skill requirements (from review): accept only `https://ridewithgps.com/(routes|trips)/<digits>` and rebuild the URL from the ID; download with `curl --proto =https --max-filesize` into a new scratch directory, no cross-host redirects; never open the downloaded file, only the script reads it (`python3 -I`); never reuse the fetched title, propose a name of letters, digits, spaces and hyphens; carry over `import-route`'s warning about a start or finish at a home, with `--from-km`/`--to-km`.
- [ ] See them fail, implement (centripetal Catmull-Rom at 2 m, then Gaussian; GPX read through `route_geometry.read_gpx`). Verify on Crit's raw data: 1.84 km, 4 traps.
- [ ] Write the skill per the spec's six steps, referring to `import-route` for the import.
- [ ] Commit.

### Task 5: Verify and publish

- [ ] App checks as CI runs them: typecheck, lint, format:check, jest.
- [ ] Unity EditMode, Mac build, Sizzle and Crit captures. Restore files Unity touches as a side effect.
- [ ] QA review of the whole branch; fix findings. Push and open a PR. Do not merge.
