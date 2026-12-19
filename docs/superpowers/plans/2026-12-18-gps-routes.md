# GPS Routes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a GPX file into a hilly, 1:1 track with Speed Traps, and let the rider race the clock on it.

**Architecture:** Pure-Python geometry (`route_geometry.py`) turns GPX into `route.json`. A Blender script turns that into models and data files, and a CLI wires them in through `assets/runtime/routes.json`. A pure TypeScript simulation owns speed, distance, traps and time; Unity draws the distance it is sent.

**Tech Stack:** Python 3 stdlib, Blender (`/Applications/Blender.app/Contents/MacOS/Blender`), Unity 6000.7.1f1, Expo/React Native, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-gps-routes-design.md`

## Global Constraints

- No new npm or Python packages. Geometry code must import and run without Blender (`bpy`).
- Route limit 20 km, minimum 0.5 km, checked before Blender starts. Never shrink a route.
- No latitude, longitude, timestamp or source path in any file written to the repo, and no network calls.
- All distances are 3D meters along the final line. Z up in data files; points are every ~2 m. `kit.right(d)` is the rider's right; the Dog rides 1.4 m right of centre.
- Steepest road 25%; steepest trainer slope 15% (`sim.maxSlope`).
- 260,000 triangles at most per track.
- Furnace and Blue Hour files under `assets/` do not change. `track-kit/kit.py` may gain helpers, but rebuilding those tracks must not change.
- Use GLOSSARY.md terms. Match the existing compact code style, with few comments. Copy uses plain words.
- Tests follow `/Users/scottandermann/.claude/skills/write-good-tests/SKILL.md`: test logic and seams, not static UI.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push. Work only in this worktree; `/Users/scottandermann/Code/badDogBikes` belongs to another session, and so do its running Unity and Expo processes (port 8099).
- The disk has about 15 GB free: remove large temporary files you create.

## Review Focus

1. Out-and-back ride (second pass a few meters off): one road drawn, Dog on it both ways, no height step. → Task 1, Task 3
2. Switchbacks stacked close together: ground never covers the lower road. → Task 3
3. Ride paused mid-file (a hole in the GPS): no invented straight road, and the user is told. → Task 1
4. Rider stops pedaling on a steep climb: speed reaches 0, never negative or NaN, and the Ride can go on. → Task 4
5. A trap crossed in one large step, or at the very start: judged exactly once. → Task 5

---

### Task 1: GPX to a clean 3D line

**Files:** Create `assets/source/route-kit/route_geometry.py`, `assets/source/route-kit/test_route_geometry.py` (unittest).

**Interfaces — Produces:**
- `class RouteError(Exception)`: message is one plain sentence for the user.
- `read_gpx(path) -> list[list[Fix]]`, where `Fix = namedtuple('Fix', 'lat lon ele')`; one list per unbroken stretch (`trkseg`, or the whole `rte`).
- `clean_line(stretches, from_km=None, to_km=None) -> Line`, where `Line` is a dataclass: `points: list[tuple[float, float, float]]`, `stations: list[float]` (3D meters, `stations[0] == 0`), `drawn: list[bool]` (False where the point reuses earlier road), `warnings: list[str]`, and properties `length`, `climb`. The first point is `(0, 0, z)` with the lowest z of the line at 0.
- `slopes(line, step=10.0) -> list[float]`: average rise over 3D run per `step` meters; the last step may be shorter.

Order: parse, project, remove duplicates and single-point spikes, handle holes, apply from/to km (measured on the raw line), check length, resample, smooth, limit slope, snap repeated road, recompute stations, zero the heights. Put limits in named constants. Length check runs on the raw line before any heavy work; a 2,000 km file must fail fast. Snapping must use a spatial grid, not compare every pair: 20 km takes under 30 s. Ignore "earlier road" within 60 m back along the line, so ordinary bends don't snap to themselves.

- [ ] **Step 1:** Write tests, building GPX files in a temp folder from a helper that takes meter coordinates:
  - known 3 km route with ±2 m noise: length within 2% of truth, climb within 15%, and every point within 5 m of the true line (world accurate)
  - 20.5 km → `RouteError` naming `20 km` and `--from-km`; the same file with `to_km=10` works and is ≈10 km; 0.3 km → error
  - no elevation → error; 2% missing → interpolated; a `<!DOCTYPE` → error; `.fit` → error containing `GPX`
  - a 400 m hole in a `trk` → longest stretch kept, with a warning naming the dropped km; the same hole in a `rte` → kept whole
  - one 500 m spike point → line stays within 5 m of truth
  - out-and-back, return pass 5 m to the side and 2 m higher → return points lie within 0.1 m (x, y, z) of the outward line away from the blend, `drawn` is False there, no z step over 25% anywhere
  - an overpass with 8 m of height difference → not snapped; a level crossing with 2 m → heights within 0.3 m at the crossing
  - a 60% ramp in the data → no slope over 25% and a warning
  - output contains no lat/lon (points start at 0,0)
- [ ] **Step 2:** Run `python3 -m unittest discover -s assets/source/route-kit -v`; expect failures.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run again; all pass, including a 20 km timing check under 30 s.
- [ ] **Step 5:** Commit.

### Task 2: Speed Traps from the line

**Files:** Create `assets/source/route-kit/speed_traps.py`, `assets/source/route-kit/test_speed_traps.py`.

**Interfaces — Consumes:** `Line`, `slopes`. **Produces:** `find_traps(line) -> list[dict]`, each `{'id': 'trap-1', 'brakeMeters': float, 'cornerMeters': float, 'exitMeters': float, 'targetKmh': int, 'side': 1 | -1}`, in riding order; `side` is 1 where the outside of the corner is on the rider's right. Never overlapping: `brakeMeters >= previous exitMeters`.

All values come from the spec's Part 3 "Where" and "Braking zone". "Approached up a climb steeper than 4%" means the average slope over the 60 m before the corner. The descent for the approach speed is the average over the 150 m before the corner. A corner starting so near the start line that its zone would have to begin before 0 m begins its zone at 0.

- [ ] **Step 1:** Tests with lines built from straights and arcs:
  - radius 20 m, 90° on the flat → one trap, 29 km/h (allow 28–31 for measuring), `cornerMeters` within 8 m of the true arc start, zone length within 5% of `((45/3.6)² − (target/3.6)²)/2 + 1.5 × 45/3.6`
  - radius 100 m, and radius 20 m turning only 30° → none
  - two 180° hairpins with 20 m between → one trap with the lower speed
  - a tight corner 60 m after a fast one, too short to slow in → merged; with 200 m between → two traps that do not overlap
  - up an 8% climb → none; down 8% → a longer zone than on the flat
  - a corner 10 m after the start → `brakeMeters == 0`
- [ ] **Step 2:** Run, expect failures. **Step 3:** Implement. **Step 4:** Run, expect pass. **Step 5:** Commit.

### Task 3: Build the track and wire it in

**Files:**
- Create `assets/source/route-kit/build_route.py` (Blender), `assets/source/route-kit/route_world.py` (mesh: road, ground, scenery, signs), `scripts/import-route.py` (CLI), `assets/source/route-kit/make_demo_route.py`, `assets/runtime/routes.json`, `src/race/routes.generated.ts`, and the demo route's outputs under `assets/{source,runtime}/route-hairpin-hill/v1/`
- Test: `assets/source/route-kit/test_import_route.py`

**Interfaces — Consumes:** Tasks 1–2. **Produces:**
- CLI: `python3 scripts/import-route.py FILE --name NAME [--from-km X] [--to-km Y] [--replace] [--check]`. `--check` prints length, climb, steepest slope, traps and warnings, and writes nothing. Errors go to stderr with exit code 1 and no traceback. Slug: lowercase letters, digits and single hyphens; an empty slug is an error. Id: `route-<slug>`. If Blender fails, nothing is registered and partial output is removed (with `--replace`, the old version stays).
- `routes.json`: `[{ "id": "route-hairpin-hill", "name": "Hairpin Hill", "folder": "route-hairpin-hill/v1", "theme": "blue-hour" }]`
- `layout.json`: `{ "id", "name", "lengthMeters", "climbMeters", "stepMeters": 10, "slopes": number[], "traps": [...Task 2 dicts without side] }`
- `racing-line.json`: `{ "closed": false, "lengthMeters", "theme": "blue-hour", "points": [[x,y,z],…], "shortcuts": [] }`
- `routes.generated.ts`: header comment "Written by scripts/import-route.py", imports each `layout.json`, exports `routeLayouts` (array). Written from `routes.json`, so it can be regenerated. Escape names safely (`json.dumps`).

Build notes:
- Reuse `Mesh`, `Sky`, `right`, `v3` from `track-kit/kit.py`. Scenery may follow `track-blue-hour/v1/build.py`, which runs on import, so copy what you need into `route_world.py`. Town or trees on both sides; no water, no sea level.
- Draw road only where `drawn` is True, with enough overlap at the ends to leave no hole.
- Ground: a height grid within about 90 m of the road, each cell from nearby road heights; within 12 m of any road point it is at least 0.3 m below that point's height. For real bridges (over 5 m) the ground follows the lower road, and the upper one gets a visible deck side.
- Buildings and trees stand on the ground, off every stretch of road, and don't float or sink on slopes.
- Asserts before export: triangles under 260,000; no ground above the road, sampled every 4 m across the road's width; no scenery within the road's width.
- Trap: chevrons painted through the braking zone, and a lit board at the corner's outside, about 2 m tall numerals readable from 60 m. Start and finish gates.
- Keep the `rl_check_0/100/200` empties like the kit's export does.
- Demo: about 4 km with a 150 m climb, a fast descent, at least three hairpins, one gentle sweep, and ±2 m noise. It is generated from a fixed seed into a temp GPX and imported through the real CLI.

- [ ] **Step 1:** CLI tests, with Blender stubbed by a `BLENDER` environment variable pointing to a small script that records its call: an over-long file exits 1, names the limit, and never calls Blender; `--check` writes nothing; a failing Blender leaves `routes.json` and the generated file unchanged; a name with quotes yields valid output; an existing slug is refused without `--replace`.
- [ ] **Step 2:** Run, expect failures. **Step 3:** Implement the CLI and the build. Run it for the demo route.
- [ ] **Step 4:** Look at `preview.png` and `profile.png` with the Read tool, and fix what looks wrong: holes, floating buildings, buried road, unreadable boards. Also build a 19 km out-and-back with switchbacks into a temp copy, confirm that it passes the asserts, and note its triangles, file size and build time in the report. Then delete it.
- [ ] **Step 5:** Run all Python tests, `npx tsc --noEmit` and `npx vitest run`. Commit, including the demo route.

### Task 4: Route Ride physics, best times and Rep

**Files:** Create `src/route/routeSim.ts`, `src/route/routeSim.test.ts`, `src/race/routes.ts`. Modify `src/app/profile.ts`, `src/app/profile.test.ts`, `src/progression/rep.ts`, `src/progression/tuning.ts`, `src/race/layouts.test.ts`.

**Interfaces — Consumes:** `routeLayouts` from `src/race/routes.generated.ts`. **Produces:**
- `src/race/routes.ts`: `type SpeedTrap = { id: string; brakeMeters: number; cornerMeters: number; exitMeters: number; targetKmh: number }`, `type RouteLayout = { id: string; name: string; lengthMeters: number; climbMeters: number; stepMeters: number; slopes: number[]; traps: SpeedTrap[] }`, `routes: RouteLayout[]`, `routeById(id): RouteLayout | undefined`
- `routeSim.ts`: `routeTuning` (every number, `as const`); `type RouteState = { layout: RouteLayout; ftp: number; riderKg: number; meters: number; speed: number /* m/s */; seconds: number; power: number; cadence: number; legs: number; finished: boolean }`; `startRoute(layout, { ftp, riderKg }): RouteState`; `stepRoute(s, dt, input: { pedaling: boolean; push: boolean }): RouteState`; `routeSlope(layout, meters): number`; `finishSeconds(s): number`
- `profile.ts`: `Profile` gains `riderKg: number` (75) and `routeBests: Record<string, number>`; `setRiderKg(profile, kg)` limits to 35–180; `type RouteResult = { routeId: string; minutesRidden: number; finishSeconds: number | null; lengthMeters: number; climbMeters: number }` (null = Forfeit); `applyRouteRide(profile, result, rideDay): { profile: Profile; report: RouteReport }`, where `RouteReport` has `rep: RepBreakdown`, `repBefore`, `repAfter`, `chainAfter`, `chainBonusEligible`, `qualifying`, `newOffers`, `previousBest: number | null`, `isBest: boolean`
- `RepBreakdown` gains `routeRep: number`, 0 for other Rides; `RepInput` gains an optional `route?: { km: number; climbMeters: number; beatBest: boolean }`

Step large `dt` internally in slices of at most 0.1 s. On the step that finishes, `seconds` is the exact time the line was crossed, not the end of the step.

- [ ] **Step 1:** Tests:
  - steady speeds at 75 kg: 200 W on the flat → 34–37 km/h; 200 W on 8% → 9–11 km/h; coasting down 10% → settles at 60–80 and never passes 80
  - coasting up 10% → speed reaches 0, not below, no NaN; pedaling again moves
  - a heavier rider is slower uphill; the same ride in 0.1 s and 0.5 s steps finishes within 0.5%
  - finishing stops `meters` at the length and the clock
  - an old save loads with `riderKg` 75 and `routeBests` `{}`; unusable saved values fall back to the defaults
  - first finish sets a best without the 50 bonus; a faster one earns it; a slower one keeps the old best; a Forfeit changes no best and gets no route Rep but keeps riding Rep
  - `rideCount`, Chain and Offers move as in a normal Ride, and depths don't change
  - every entry in `routes`: `slopes.length === Math.ceil(lengthMeters / stepMeters)`, summed rises match `climbMeters` within 5%, traps in order and not overlapping, length ≤ 20,000
- [ ] **Step 2:** Run `npx vitest run`, expect failures. **Step 3:** Implement. Share the Rep, Chain and Offer code with `applyRide` instead of copying it. **Step 4:** Run tests and `npx tsc --noEmit`. **Step 5:** Commit.

### Task 5: Speed Trap rules

**Files:** Create `src/route/speedTraps.ts`, `src/route/speedTraps.test.ts`. Modify `src/route/routeSim.ts`.

**Interfaces — Consumes:** Task 4's types. **Produces:**
- `RouteState` gains `traps: TrapState` with `type TrapResult = { index: number; cleared: boolean; penaltySeconds: number; speedKmh: number }`, `TrapState = { next: number; brakingSince: number | null; results: TrapResult[] }`
- `trainerLoad(s: RouteState): { mode: 'slope'; slope: number } | { mode: 'brake'; level: number }`: slope limited to ±`sim.maxSlope`, level 0–1
- `trapView(s): { state: 'none' | 'warn' | 'braking' | 'cleared' | 'busted'; targetKmh: number; metersToCorner: number; penaltySeconds: number }`: `warn` from 5 s before the zone; a result shows until the corner's end or for 2.5 s, whichever is later
- `nearTrap(s): boolean`: true from 5 s before a zone (by current speed, at least 50 m) until that corner's end
- `finishSeconds` includes penalties; add `penaltySeconds(s): number`

- [ ] **Step 1:** Tests on small hand-made layouts:
  - coasting from 45 km/h into a 28 km/h trap clears it before the corner; so does coasting from 70 km/h on a 15% descent, with a zone sized by the spec's formula
  - pedaling at 75% FTP through it from 45 km/h → busted, with a penalty of 2 + 0.5 × km/h over, limited to 10; 1 km/h over → no penalty
  - load is `brake` rising to 1 over 1.5 s, and returns to `slope` on the step that reaches the target; accelerating again before the corner does not brake or penalize
  - entering under the target → never any `brake`
  - one 5 s step across a whole zone and corner judges it once; a trap with `brakeMeters` 0 works from a standing start
  - two traps in a row are judged separately, and a finish time equals riding time plus both penalties
  - coasting to a stop inside a zone releases the brake
- [ ] **Step 2–5:** Fail, implement, pass, run the type check, commit.

### Task 6: Unity draws open routes

**Files:** Modify `unity/BadDogRace/Assets/Race/RaceTrack.cs`, `RaceDirector.cs`, `RaceTheme.cs`, `Assets/Editor/ArtSync.cs`, `Assets/Editor/RaceBuild.cs` (only if needed), `Assets/Tests/EditMode/RaceTests.cs`; add the synced demo route under `Assets/Resources/Tracks/route-hairpin-hill/` with its `.meta` files.

**Interfaces — Consumes:** `assets/runtime/routes.json` and Task 3's files; the rig message's `track` is the route id. **Produces:** `-raceTrack route-hairpin-hill` works in the preview player.

- `RaceTrack` reads `closed` (missing means true) and `theme` from the JSON; `RaceTheme.For` uses the theme name. Nothing indexes the first Shortcut when there is none. `LaneMeters` and positions behave on open tracks: the Dog stays at the finish instead of wrapping.
- The attract loop rides the whole open route and restarts. The screenshots cover a climb, a hairpin and a trap board.
- `ArtSync` copies every route in `routes.json` and removes synced `route-*` folders no longer listed.
- First clone the Unity library: `cp -Rc /Users/scottandermann/Code/badDogBikes/unity/BadDogRace/Library unity/BadDogRace/Library`; if Unity rejects it, delete the copy and let Unity import from scratch. Commands are in `docs/unity-build.md`.

- [ ] **Step 1:** Unity EditMode tests: riding the demo route from 0 to its length in 0.25 m steps never jumps 0.5 m or turns 4° in one step; the pose at the length and 50 m past it is the same; the height gained matches the route's climb within 5%; parsed length matches `lengthMeters` within 0.1 m; furnace and blue-hour still load as closed.
- [ ] **Step 2:** Run, expect failures. **Step 3:** Implement and sync. **Step 4:** Tests pass. Build the Mac player, take route screenshots, and look at them. Check that the Dog is on the road, the ground doesn't cover it, the boards are readable and Blue Hour still looks right. If the fault is in the model, fix `route_world.py` and re-import.
- [ ] **Step 5:** Commit source and synced files, not builds.

### Task 7: Screens

**Files:** Create `src/app/RouteRideScreen.tsx`, `src/app/RouteSummaryScreen.tsx`, `src/app/RoutesPanel.tsx`. Modify `App.tsx`, `src/app/HomeScreen.tsx`, `src/app/RideScreen.tsx` (only to share HUD pieces), `src/race/protocol.ts`, `src/race/protocol.test.ts`.

**Interfaces — Consumes:** Tasks 4–6. **Produces:** `rigMessage`'s track accepts a route id; `FrameMsg` uses `phase: 'challenge'`, `rivalMeters: null`, `shortcut: 'none'`, `shortcutIndex: -1`, `effort: power / ftp`.

- Routes panel and HUD as in the spec's Part 2. The weight control is − and + buttons of 1 kg on the Routes panel. Times show as `m:ss` or `h:mm:ss`.
- Trap banner: warn "Brake to 28 km/h · 80 m", braking "Ease off · 41 → 28 km/h · trainer braking", cleared "✓ Cleared", busted "✕ Too fast · +6.5 s".
- ×5 toggles a faster demo clock through small steps, and runs at ×1 while `nearTrap`. Keys: Space pedals, P pushes, F toggles ×5.
- The result is reported once. Summary: finish time, penalties per trap, best or difference to the best, and Rep rows.
- Put the panel near "Start a Ride". Follow DESIGN_SYSTEM.md, and check the layout at 390 px and at desktop width. Announce trap results with an accessibility live region.

- [ ] **Step 1:** Tests only for logic: the time format (59.9 s → `1:00`, 3600 → `1:00:00`), and a route's rig message carrying its id with no rival.
- [ ] **Step 2–4:** Implement; `npx tsc --noEmit` and `npx vitest run` pass. Then run the app on web on a free port other than 8099 and ride Hairpin Hill to the finish: one trap cleared, one busted, a Forfeit, and a normal Threshold Ride still starts. Use whatever headless browser is available locally, and save screenshots outside the repo. If none is available, say so plainly. Stop the server you started.
- [ ] **Step 5:** Commit.

### Task 8: Skill and docs

**Files:** Create `.claude/skills/import-route/SKILL.md`, `docs/adr/0007-route-rides-and-speed-traps.md`. Modify `GLOSSARY.md`, `docs/unity-build.md`, `docs/PRD.md` (short: user stories plus scope), `docs/adr/0006-speed-from-watts-and-slope.md` (one line pointing to 0007).

- The skill follows the spec's "Skill" section. It starts with `--check`, shows the result, asks before importing only if there are warnings or the route seems to start at a home, and gives exact commands with expected output. It explains what to look for in both previews. It includes the privacy note, the 20 km rule with `--from-km`/`--to-km`, replacing, and how to remove a route. Its description triggers on "import this GPX", "make a track from this ride" and similar.
- ADR 0007: Route Rides have no Plan, so ADR 0001's floor doesn't apply; why speed is physical there and not in Regions; why easing off brakes; why the trainer's brake ramps.
- Glossary: Route, Route Ride, Speed Trap, Braking Zone, Time Penalty. Update Ride, Run, Slope and Map so nothing contradicts them.

- [ ] **Step 1:** Write them. **Step 2:** Follow the skill literally with a new synthetic GPX, through Unity sync and tests, then remove that route with the skill's own removal steps; `git status` must be clean afterward. Fix every step that didn't work as written. **Step 3:** Commit.
