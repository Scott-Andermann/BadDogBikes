# Barricade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Barricade, a 4.5 km woods loop with two steep walls, and make scenery on Routes over 4 km build around the rider as they ride.

**Architecture:** The script that draws the six tracks moves into the route kit, and Barricade is imported from it. `SceneryStretches` decides which 60 m stretches of road are near the rider. `RouteScenery` builds and frees them through a new `SceneryTheme.DressStretch`. Routes of 4 km or less keep today's path.

**Tech Stack:** Unity 6 (6000.7.1f1) C#, Python 3.9 standard library, Blender.

**Spec:** `docs/superpowers/specs/2026-12-22-tracks-and-environments-design.md` (step 1 of its build order)

## Global Constraints

- Sizzle, Crit, Summit Speedway, Hairpin Hill and the Region tracks do not change: same files, placement and captures.
- No speed, Speed Trap, Spill, progression or app screen changes.
- At most 100,000 triangles of scenery exist at once on a Route over 4 km.
- Overhead objects are at least 5.6 m above the road. Nothing enters the road or the camera's path.
- Lights passing overhead stay under three a second. The tunnel's and canopy's are 6 m apart, so both belong where riders stay under 64 km/h.
- No brands, readable words or likenesses of real places.
- Python runs on 3.9. No new packages. No GPX files in the repo (`*.gpx` is git-ignored).
- Only `woods` streams in this step. A long `race-night` Route keeps building everything at once.

## Review Focus

- A ride position that is NaN, infinite or huge: the scene keeps its current scenery and does not freeze. (Task 2)
- A jump, such as joining late or restarting: scenery is complete on the next frame, with no bare road. (Task 2)
- Reduce Motion switched on mid-ride: stretches built afterwards stay hidden too, and return when it is switched off. (Task 2)
- The lap line: no gap or doubled posts where the last stretch meets the first. (Task 2)
- A long ride: memory does not grow lap after lap. (Task 2)

---

### Task 1: The track-drawing script

**Files:**
- Move: `docs/superpowers/specs/2026-12-22-tracks-and-environments/concepts.py` → `assets/source/route-kit/make_concept_routes.py`
- Create: `assets/source/route-kit/test_concept_routes.py`
- Modify: the link to `concepts.py` in the spec

**Interfaces:**
- Produces: `TRACKS: dict[str, Callable[[], list[tuple[float, float, float]]]]`, and `python3 make_concept_routes.py <new folder>`, which writes `route-barricade.gpx` and five others.

- [ ] **Step 1:** Move the file, update its usage line and docstring to the new path, and fix the spec's link.
- [ ] **Step 2:** Write the test. It runs the script into a temporary folder, then cleans each file the way `import-route.py` does (`read_gpx`, `clean_line` with the width, `place_line`, `find_traps`).

```python
EXPECTED = {  # width, km, climb in m, Speed Traps, loop
    'route-barricade': (4.5, 4.51, 104, 0, True),
    'route-tailspin': (12, 3.78, 59, 2, True),
    'route-rattlesnake': (10, 9.16, 219, 5, False),
    'route-dog-bone': (10, 3.15, 9, 6, True),
    'route-lighthouse-road': (10, 19.99, 400, 0, False),
    'route-caldera': (9, 6.53, 298, 4, False),
}

def test_every_track_still_imports_as_approved(self):
    for name, (width, km, climb, traps, loop) in EXPECTED.items():
        with self.subTest(name):
            line = place_line(clean_line(read_gpx(self.folder / f'{name}.gpx'), width=width))
            self.assertAlmostEqual(line.length / 1000, km, delta=.01)
            self.assertAlmostEqual(line.climb, climb, delta=1)
            self.assertEqual((len(find_traps(line)), line.loop, line.warnings), (traps, loop, []))
```

- [ ] **Step 3:** Run `python3 -m unittest discover -s assets/source/route-kit`. Expected: the new test passes. The only error is the existing `test_slopes_per_step`, which needs Python 3.10.
- [ ] **Step 4:** Change `LIGHTHOUSE_SCALE` by +2% and confirm the test fails at the 20 km limit. Restore it.
- [ ] **Step 5:** Commit: `Add the script that draws the six new tracks`.

### Task 2: Scenery that builds around the rider

**Files:**
- Create: `unity/BadDogRace/Assets/Race/RoadGrid.cs`, `unity/BadDogRace/Assets/Race/SceneryStretches.cs`
- Modify: `RouteScenery.cs`, `SceneryTheme.cs`, `WoodsTheme.cs` in `unity/BadDogRace/Assets/Race/`
- Test: `unity/BadDogRace/Assets/Tests/EditMode/LongRouteSceneryTests.cs`

**Interfaces:**

```csharp
/// Points on the ground, sorted into squares so that nearby ones are quick to find.
public class RoadGrid { public RoadGrid(IEnumerable<Vector2> points); public bool Any(Vector2 at, float within); } // true when a point is closer than `within`

public readonly struct Stretch { public readonly int Index, FirstJoint, EndJoint; } // EndJoint is not included

public class SceneryStretches
{
    public const float Meters = 60f, Build = 400f, Drop = 460f;
    public SceneryStretches(RaceTrack track, int joints);
    public Stretch[] All { get; }
    /// Meters in a straight line from the road at `meters` to the nearest part of `stretch`.
    public float Away(Stretch stretch, float meters);
}

// RouteScenery
public const float LongMeters = 4000f;
public bool Long { get; }                 // the Route is over LongMeters and its theme can dress stretches
public GameObject Add(SceneryMesh shape, string name, Transform parent, Material material); // was void

// SceneryTheme
public virtual bool ByStretch => false;   // true in WoodsTheme
public virtual void DressStretch(RouteScenery scenery, Stretch stretch, float spacing) { }
```

Decisions:

- `All` divides the lap's joints (`RouteScenery.JointMeters`) into `Round(length / 60)` runs that differ by at most one joint, so none is lost or doubled at the line.
- A long Route calls `Dress(scenery, 0f)`, which already builds landmarks and leaves out the roadside. Each stretch then gets `DressStretch` and its own joints on the road.
- Stretch meshes hang under the same `posts`, `trees` and `joints` groups as today, so Reduce Motion needs no new code.
- Per `Step`: drop every stretch farther than `Drop`, then build missing ones within `Build`. Build one per call, nearest first. Build all of them on the first call, or when the rider moved more than 30 m since the last one.
- `Step` returns early for a position that isn't finite. `PoseAt` already wraps or clamps the rest.
- Dropping a stretch destroys its objects and meshes, and removes them from `meshes`.
- Trees use `new System.Random(75 + stretch.Index)`, and keep today's left-right order by the joint's number along the whole lap.
- `TreePlaces` keeps its signature and results. It and `DressStretch` share one private method, which uses two `RoadGrid`s in place of the full scans of `road` and `kept`.
- On a long Route, `WoodsTheme` asks `AddCrowd` for `simple: true`. The full rider models are about 13,000 triangles each.

- [ ] **Step 1:** Before changing code, sync, build the Mac preview, and capture into scratch `before/`: Sizzle at `-raceClip 35 -raceSpeed 4` and Crit at `-raceClip 380 -raceSpeed 8`. From a throwaway EditMode test, also save every vertex of Sizzle's scenery to `before/sizzle.txt`.
- [ ] **Step 2:** Write the tests below. They need a long woods Route before Barricade exists, so they build one in memory: `Loop()` is a `RaceTrack` from JSON for a closed, 4.5 m wide, 4.4 km rounded loop of two parallel 2 km straights 130 m apart, with a point every 2 m and `y` rising and falling by 20 m. `Ride(scenery, from, to)` calls `Step` every 0.5 m.

```csharp
[Test] public void EveryRoadInViewHasPosts()
// Ride 0 → 2 laps. Every 50 m: each joint within 360 m in a straight line has a "posts" or "trees" vertex within 5 m.
// Covers the lap line, and the far straight 130 m away.

[Test] public void AJumpLeavesNoBareRoad()
// Step(100), then one Step(2300): the same check passes at once.

[Test] public void AStretchLooksTheSameEveryLap()
// Sorted "trees" vertices at 500 m equal those at 500 m + one lap, after riding there.

[Test] public void ALongRideStaysInBudgetAndFreesWhatItLeaves()
// Over 3 laps, triangles in all MeshFilters stay under 100,000. Resources.FindObjectsOfTypeAll<Mesh>().Length
// after lap 3 equals the count at the same place after lap 1.

[Test] public void StretchesBuiltDuringReduceMotionStayHidden()
// Step(100, true), ride to 1500 with true: no active posts or trees. Step(1500, false): they show.

[TestCase(float.NaN)] [TestCase(float.PositiveInfinity)] [TestCase(-1e9f)] [TestCase(1e9f)]
public void ABrokenPositionDoesNotBreakTheScene(float meters)
// Step(100), Step(meters), Step(100): no exception, and the bare-road check passes at 100 m.

[Test] public void TheRoadsideLeavesRoomForRidersAndTheCamera()
// AssertClear at 0, 1100, 2200 and 3300 m. Make RideExcitementTests.AssertClear internal to share it.

[Test] public void ShortRoutesStillBuildEverythingAtOnce()
// Sizzle, Crit and Summit Speedway: Long is false.
```

- [ ] **Step 3:** Run the EditMode tests ([command](../../unity-build.md)). Expected: the new file does not compile yet, because `Long`, `Stretch` and `SceneryStretches` are missing.
- [ ] **Step 4:** Implement `RoadGrid`, then switch `TreePlaces` to it. Run the throwaway vertex dump again. Expected: identical to `before/sizzle.txt`.
- [ ] **Step 5:** Implement `SceneryStretches`, `DressStretch` and the `RouteScenery` changes. Run all EditMode tests. Expected: PASS.
- [ ] **Step 6:** Check that the tests can fail. Skip the mesh cleanup: the budget test fails. Use distance along the road in `Away`: `EveryRoadInViewHasPosts` fails. Restore both.
- [ ] **Step 7:** Capture `after/` and compare with `before/`. Expected: no visible difference on Sizzle or Crit. Delete the throwaway test.
- [ ] **Step 8:** Commit: `Build a long Route's roadside around the rider`.

### Task 3: Barricade in the app

**Files:**
- Create: `assets/scenery/route-barricade.json`
- Generated by the importer: `assets/source/route-barricade/`, `assets/runtime/route-barricade/`, `assets/runtime/routes.json`, `src/race/routes.generated.ts`
- Generated by `ArtSync`: `unity/BadDogRace/Assets/Resources/Tracks/route-barricade/`
- Modify: `docs/unity-build.md`, `.claude/skills/build-track/SKILL.md`, `unity/BadDogRace/Assets/Tests/EditMode/LongRouteSceneryTests.cs`

**Interfaces:**
- Consumes: `make_concept_routes.py` (Task 1), `RouteScenery.Long` (Task 2).
- Produces: Route ID `route-barricade`, name `Barricade`.

- [ ] **Step 1:** Write the settings:

```json
{
  "theme": "woods",
  "landmarks": [
    { "type": "tunnel", "fromMeters": 800, "toMeters": 835 },
    { "type": "canopy", "fromMeters": 1380, "toMeters": 1450 },
    { "type": "arch", "atMeters": 2130 },
    { "type": "arch", "atMeters": 3520 },
    { "type": "crowd", "fromMeters": 4490, "toMeters": 4508 }
  ]
}
```

- [ ] **Step 2:** Import it:

```sh
SCRATCH=$(mktemp -d)
python3 assets/source/route-kit/make_concept_routes.py "$SCRATCH/gpx"
python3 scripts/import-route.py "$SCRATCH/gpx/route-barricade.gpx" --name Barricade --width 4.5
```

Expected: `Barricade · 4.51 km loop · 104 m climb · 14% steepest grade · 0 Speed Traps`, then `Built route-barricade`. `git diff --stat` shows no change to any other Route's files.

- [ ] **Step 3:** Run `ArtSync.Sync`. Extend `EveryRoadInViewHasPosts`, `ALongRideStaysInBudgetAndFreesWhatItLeaves` and `TheRoadsideLeavesRoomForRidersAndTheCamera` to run on `route-barricade` with its real settings as well. Run all EditMode tests. Expected: PASS, including the existing test that checks every settings file.
- [ ] **Step 4:** Run `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`. Expected: PASS.
- [ ] **Step 5:** Build the Mac preview. Capture at 770, 1350, 2100, 3490 and 4460 m (30 m before each landmark), at 1700 m on the first wall, and once with `-raceReducedMotion`. Look at each one: nothing hides the road, and no stretch of roadside pops into view. Move landmarks if a shot needs it, then rerun Step 3. Keep the tunnel and canopy off the descents: a simulated 450 W, 100 kg rider reaches about 42 km/h on the flat before the first wall, but 80 km/h on the way down.
- [ ] **Step 6:** Build the web version (`RaceBuild.BuildWebGL`) and ride one lap in the browser: Home → Routes → Barricade. Check the name, distance, climb, laps control, map and finish time. Report that iOS was not run.
- [ ] **Step 7:** Compare the size of the Mac preview build with and without Barricade, and note it in the pull request.
- [ ] **Step 8:** Update the docs. `unity-build.md`: scenery on Routes over 4 km builds around the rider, and how to recreate the six GPX files. `build-track`: woods landmarks still look best under 5 m wide, and long `race-night` Routes don't stream yet.
- [ ] **Step 9:** Restore any Unity scene or project settings files the build touched. Commit: `Add Barricade, a woods loop with two steep walls`.

### Task 4: Sign-off

- [ ] **Step 1:** Review the whole branch against the spec and this plan, and fix what it finds.
- [ ] **Step 2:** Show Scott the Barricade screenshots and the web check. Open the pull request only when Scott asks for it.
- [ ] **Step 3:** On Scott's iPhone, compare frame rate and load time on Crit and Barricade. If no phone is available, the pull request says they are unmeasured.
