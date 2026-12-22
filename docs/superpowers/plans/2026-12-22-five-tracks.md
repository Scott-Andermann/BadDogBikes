# Five Tracks and Three Environments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add Tailspin, Rattlesnake, Dog Bone, Lighthouse Road and Caldera, with the Drive-In Dusk, Low Tide and Hothouse environments they ride through.

**Architecture:** `theme` in `assets/scenery/<route-id>.json` picks a look. The importer models sky, ground and far scenery from a table of looks and writes the look's name into `racing-line.json`. Unity picks light and haze in `RaceTheme.For`, and the roadside and landmarks in a `SceneryTheme` class per environment.

**Tech Stack:** Unity 6 (6000.7.1f1) C#, Python 3.9 standard library, Blender.

**Spec:** `docs/superpowers/specs/2026-12-22-tracks-and-environments-design.md` (steps 2 to 4 of its build order). Concept sketches: `docs/superpowers/specs/2026-12-22-tracks-and-environments/environments.png`.

Each environment is its own pull request, stacked: `t3/drive-in-dusk` (Tasks 1 and 2), `t3/low-tide` (Task 3), `t3/hothouse` (Task 4).

## Global Constraints

- Existing Routes (Sizzle, Crit, Hairpin Hill, Summit Speedway, Barricade) and the three Region tracks do not change: same files, placement and captures.
- No speed, Speed Trap, Spill, progression or app screen changes. The road shapes from `make_concept_routes.py` do not change.
- Grades: at most 15% on short hills of about 150 m, 8% on steady climbs. `import-route.py --check` must print no `too steep for a trainer` warning, and `src/race/layouts.test.ts` must pass without adding to `steepOnPurpose`.
- At most 100,000 triangles of Unity-built scenery (roadside plus landmarks) exist at once on every new Route. The imported model stays under `route_world.py`'s 260,000-triangle `BUDGET`.
- Overhead objects are at least 5.6 m above the road (`RouteScenery.Overhead`). Nothing enters the road or the camera's path, or hides a Speed Trap sign or banner. Landmarks fit the Route's real width (9 to 12 m).
- No landmark touches a Braking Zone (`brakeMeters`–`cornerMeters` in the built `layout.json`).
- Nothing flashes. Lights or bright openings passing overhead stay under three a second at the speed a 450 W, 100 kg rider reaches there (6 m apart needs under 64 km/h).
- Roads keep dark asphalt in every look. Braking arrows have at least 3:1 contrast with it.
- Reduce Motion hides the roadside and all drifting things (tumbleweeds, dust, gulls, fireflies, embers). The lighthouse beam, Ferris wheel and boats stop where they are.
- No brands, readable words, or likenesses of real places. Signs show pictures.
- Vertex colors only: no textures, no new packages. Python runs on 3.9. No GPX files in the repo.
- Meshes and materials made at run time are freed (use `RouteScenery.Add` and its material handling).
- A long Route gives the same roadside at the same place every lap: random choices depend on the stretch, not on time or order.

## Review Focus

- A misspelled theme, a broken settings file or a bad `sea` value: the importer stops with a clear message, and leaves nothing half-built.
- Reduce Motion switched on and off mid-ride: moving parts hide or stop, then return, including in stretches built meanwhile.
- A NaN, infinite or huge ride position reaching moving landmarks as well as stretches.
- One-way Routes: nothing assumes the road is a loop, at the start or at the finish.
- A long ride: no mesh, material or object count grows from lap to lap or stretch to stretch.

---

### Task 1: Switchable looks

**Files:**
- Modify: `scripts/import-route.py`, `assets/source/route-kit/route_world.py`, `assets/source/route-kit/build_route.py`
- Modify: `unity/BadDogRace/Assets/Race/SceneryTheme.cs`, `RouteScenery.cs`, `WoodsTheme.cs`; create `RoadsideRoom.cs` beside them
- Test: `assets/source/route-kit/test_import_route.py`, `test_route_world.py`; Unity EditMode tests

**Interfaces — produces:**

- Python: a table `LOOKS` keyed by look name, holding sky, ground colors, road trim colors and what stands farther out. It lives in a module that imports without Blender (`assets/source/route-kit/looks.py`), so `import-route.py` can check names against it. Scenery themes map to looks: no settings file, `woods` → `blue-hour`; `race-night` → `blue-hour` with buildings in place of trees; an environment's theme name is its own look name. This replaces `IN_TOWN` and `inTown`.
- `racing-line.json`, `route.json` and the `routes.json` entry carry the look's name in `theme`.
- C#: `SceneryTheme` gains `public virtual void Step(RouteScenery scenery, float meters, bool reducedMotion) { }`, called from `RouteScenery.Step` every frame, only with a finite `meters`.
- C#: `WoodsTheme`'s private `Room` becomes `RoadsideRoom` (same behavior), and its `Taken` margins become shared, for the new themes to place things clear of the road, the camera, landmarks and Speed Traps.

Only `blue-hour` exists as a look after this task. Do not add empty entries for the others.

- [ ] **Step 1:** Record the evidence that existing Routes stay the same. Before changing code, dump everything `RouteWorld` and `make_sky` produce (vertices, faces, colors) for all five Routes, from their committed `assets/source/<id>/v1/route.json`, to a scratch folder with a throwaway Blender script.
- [ ] **Step 2:** Write failing tests for `import-route.py`: an unknown theme, unreadable JSON, a missing `theme` and settings that aren't an object each raise `RouteError` naming the settings file; no settings file still gives `blue-hour`; `race-night` still gives buildings. `--check` reports the same errors.
- [ ] **Step 3:** Implement the importer side. A committed `route.json` that still has `inTown` must not matter: rebuilds write a new one.
- [ ] **Step 4:** Implement the Unity side, with a test that a theme's `Step` never receives a value that isn't finite.
- [ ] **Step 5:** Repeat the dump. Expected: identical for all five Routes. Run Python, EditMode and Jest suites. Expected: PASS.
- [ ] **Step 6:** Commit.

### Task 2: Drive-In Dusk, with Tailspin and Rattlesnake

**Files:**
- Modify: `looks.py`, `route_world.py`, `RaceTheme.cs`, `SceneryTheme.cs`
- Create: `unity/BadDogRace/Assets/Race/DriveInTheme.cs`, `assets/scenery/route-tailspin.json`, `assets/scenery/route-rattlesnake.json`
- Generated: both Routes' source, runtime and Unity files, `routes.json`, `routes.generated.ts`
- Test: `unity/BadDogRace/Assets/Tests/EditMode/EnvironmentTests.cs` (shared by Tasks 2 to 4), `LongRouteSceneryTests.cs`
- Docs: `docs/unity-build.md`, `.claude/skills/build-track/SKILL.md`, `GLOSSARY.md`

**Interfaces:** theme and look name `drive-in`; landmarks `rock-arch` (at), `movie-screen` (from–to), `fuel-stop` (from–to), `trestle` (at). `ByStretch` is true.

Appearance (spec tables and sketch): violet-to-orange sky with a large low sun; rust and clay ground; saguaros, rocks and low reflector posts beside the road; mesas farther out; tumbleweeds and blowing dust that never cross the road. The fog color matches the sky's lowest band.

Settings start from the spec's Starting positions table. Import widths: Tailspin 12, Rattlesnake 10.

- [ ] **Step 1:** Write failing tests: each landmark clears the road, camera and overhead limits at 12 m and 10 m; the roadside passes the existing clear-road check; both Routes stay under 100,000 triangles; Reduce Motion hides the roadside and tumbleweeds and brings them back; `route-rattlesnake` joins the cases in `LongRouteSceneryTests` (a one-way Route, so fix any loop assumption in those helpers without weakening the loop cases).
- [ ] **Step 2:** Implement the look and the theme. Write the settings, then draw the GPX files and import:

```sh
SCRATCH=$(mktemp -d)
python3 assets/source/route-kit/make_concept_routes.py "$SCRATCH/gpx"
python3 scripts/import-route.py "$SCRATCH/gpx/route-tailspin.gpx" --name Tailspin --width 12
python3 scripts/import-route.py "$SCRATCH/gpx/route-rattlesnake.gpx" --name Rattlesnake --width 10
```

Expected: `3.78 km loop · 59 m climb · 13% steepest grade · 2 Speed Traps`, and `9.16 km · 219 m climb · 8% steepest grade · 5 Speed Traps`. No other Route's files change.

- [ ] **Step 3:** `ArtSync.Sync`, then all EditMode tests. Expected: PASS.
- [ ] **Step 4:** Build the Mac preview. Capture 30 m before every landmark, 30 m before every Speed Trap corner, the start, the finish, and one `-raceReducedMotion` view. Look at each frame, compare with the sketch, and fix what looks wrong: floating or buried objects, gaps in the ground, hard fog edges, a hidden sign, a landmark that doesn't read as what it is.
- [ ] **Step 5:** Update the docs where they list themes and long Routes.
- [ ] **Step 6:** Run Python, EditMode, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`. Restore Unity scene and project settings side effects. Commit.

### Task 3: Low Tide, with Dog Bone and Lighthouse Road

**Files:** as Task 2, with `LowTideTheme.cs`, `assets/scenery/route-dog-bone.json`, `assets/scenery/route-lighthouse-road.json`; also `RouteScenery.cs` (`Settings` gains `sea`).

**Interfaces:** theme and look name `low-tide`; landmarks `lighthouse` (at), `pier-wheel` (at), `cliff-tunnel` (from–to), `crowd` (from–to, simple fans). Settings gain `"sea": "left"` or `"right"`. It is required for `low-tide` and refused for every other theme, in the importer (clear `RouteError`) and in the every-settings-file test.

Appearance: pale blue to peach sky with a small low sun and clouds; grass and sand; white railings on the sea side, beach huts and grass on the other; boats and headlands farther out; gulls and bobbing boats. The lighthouse beam turns once every 6 seconds. The Ferris wheel turns slowly.

Sea: on the named side the ground falls away to a flat sea that runs out into the haze. Dog Bone (`left`) is a small island with sea around the outside of its loop; the strip between its straights stays land. Lighthouse Road (`right`) has hills, so its sea side can be a cliff. Where a bend brings land and sea sides together, the road's support always wins: no water over a road, no gap beside it. `check_ground` still passes.

The bright sky makes Speed Trap banners and ride numbers harder to read: banners keep dark faces and gain a dark frame if one gets lost against the sky.

Import widths: 10 for both.

- [ ] **Step 1:** Write failing tests: those of Task 2 for this environment; `sea` missing, misspelled or on another theme is refused; terrain on the sea side ends below sea level and on the land side stays above it, on both Routes; pier-wheel stands on the sea side; beam, wheel and boats hold still during Reduce Motion and resume. `route-lighthouse-road` joins the long Route cases.
- [ ] **Step 2:** Implement, write the settings, import `Dog Bone` and `Lighthouse Road`. Expected: `3.15 km loop · 9 m climb · 2% · 6 Speed Traps`, and `19.99 km · 400 m climb · 13% · 0 Speed Traps`.
- [ ] **Step 3 to 6:** As Task 2's Steps 3 to 6. Also capture the sea beside the road at three more places on each Route.

### Task 4: Hothouse, with Caldera

**Files:** as Task 2, with `HothouseTheme.cs` and `assets/scenery/route-caldera.json`.

**Interfaces:** theme and look name `hothouse`; landmarks `lava-falls` (at), `rope-bridge` (at), `vine-tunnel` (from–to), `dog-gate` (at).

Appearance: near-black green sky with stars and a red glow; deep green ground, darker toward the volcano; ferns and glowing mushrooms beside the road; a volcano with lava streams farther out; fireflies and rising embers. It must stay bright enough to read the road ahead.

Ground: between neighboring laps of the spiral, the nearest-road height can leave tall steps. If captures show them, blend the height between laps for this look only. The road does not move and `check_ground` still passes. Up to 4.9 km of road is within view at once, so the roadside is sparser than Sizzle's to stay under the triangle limit.

Import width: 9.

- [ ] **Step 1:** Write failing tests: those of Task 2 for this environment. `route-caldera` joins the long Route cases (choose the triangle check's sampling so it covers the inner laps).
- [ ] **Step 2:** Implement, write the settings, import `Caldera`. Expected: `6.53 km · 298 m climb · 14% · 4 Speed Traps`.
- [ ] **Step 3 to 6:** As Task 2's Steps 3 to 6. Also capture four places where another lap of the spiral is in view.

### Task 5: Check in the browser

- [ ] **Step 1:** `RaceBuild.BuildWebGL`, then start `npx expo start --web`. All ten Routes appear in the app with the right distance and climb. Start a ride on each new Route: the Unity scene loads its own look, and ride numbers read clearly, above all over Low Tide's sky.
- [ ] **Step 2:** Measure app size: the Mac preview before Task 1 and after Task 4.
- [ ] **Step 3:** Report what was not checked: iPhone frame rate and load time, and a real trainer.
