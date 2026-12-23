# Crit in the Neon Alley Style Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Crit look like the approved Blue Hour concept art from the chase camera on a portrait phone.

**Architecture:** Sky and road come from a new `race-night` look in the Blender route kit, and Crit's model is rebuilt from its saved `route.json` (the GPX is not needed). The street is built at load time by `RaceNightTheme.cs`, with one new class for a shopfront.

**Tech Stack:** Unity 6000.7.1f1 (C#), Blender Python, unittest, NUnit EditMode.

**Spec:** `docs/superpowers/specs/2026-12-22-crit-neon-alley-design.md`. Reference art: `assets/source/neon-alley-v1/scene-canal.png`.

**Work in:** `/Users/scottandermann/.t3/worktrees/badDogBikes/crit-neon-alley` (branch `t3/crit-neon-alley`). Unity and player commands are in `docs/unity-build.md`.

## Global Constraints

- Shapes and vertex colors only. No textures, images or words.
- Only Crit changes. `blue-hour`, which `woods` tracks use, stays as it is.
- Nothing over the road below `RouteScenery.Overhead` (5.6 m).
- Speed Trap signs stay visible: nothing from this theme within `RoadsideRoom.TrapInSight`.
- Roadside scenery stays under 100,000 triangles.
- Same seed, same lap every ride. Nothing new moves or flickers.
- Keep the group name `barriers` (hidden by Reduce Motion) and the mesh names `barriers`, `shopfronts`, `shop lights`.
- No new tests for how scenery looks. Existing tests keep passing.
- Restore any project or scene settings files Unity changes on its own.

## Review Focus

1. A Speed Trap sign hidden by a new sign, awning or pole: the sign is visible from the braking point.
2. A protruding sign or awning inside a tight turn: it never reaches the road or camera.
3. Phone load with shops along the whole lap: under 100,000 triangles.
4. The new look has no light or fog entry and falls back to orange `furnace`: Crit stays blue.
5. Shops and pavement on Crit's hills: nothing floats or covers the road.

---

### Task 1: Sky and road

**Files:**
- Modify: `assets/source/route-kit/looks.py`, `assets/source/route-kit/route_world.py` (`make_sky`, `add_road`)
- Modify: `unity/BadDogRace/Assets/Race/RaceTheme.cs`
- Modify: `assets/source/route-crit/v1/route.json`, `assets/runtime/route-crit/v1/racing-line.json`, `assets/runtime/routes.json` (theme only)
- Regenerate: `assets/runtime/route-crit/v1/{track,sky}.fbx`, `assets/source/route-crit/v1/{meta.json,preview.png,profile.png}`
- Test: `assets/source/route-kit/test_import_route.py`, `unity/BadDogRace/Assets/Tests/EditMode/RideExcitementTests.cs`

**Interfaces:**
- Produces: look `'race-night'` in `LOOKS`; `THEMES['race-night'] = ('race-night', {})`.
- Optional look keys: `sky['crescent']` (color of the disc that bites the moon), `sky['towers']` (layers, far to near: color, count, lowest, highest top in degrees, ringed share), `sky['clouds']` (already supported), `'grid'` (road line color).

- [ ] **Step 1: Prepare the worktree and take "before" pictures.** Run `npm ci`; clone `unity/BadDogRace/Library` from the main checkout with `cp -Rc`. Run `ArtSync.Sync` and `RaceBuild.BuildMac`, then capture `-raceTrack route-crit -raceClip <m> -raceSpeed 8` at 40, 370, 870, 1400 and 1550 m into the scratch folder.
- [ ] **Step 2: Change the failing tests.** In `test_the_settings_theme_picks_the_look_the_model_takes`, expect `('race-night', 'race-night', None)` and `('woods', 'blue-hour', None)` as (theme, look, farther). Add to `RideExcitementTests`:

```csharp
[Test]
public void CritIsLitForItsOwnSky()
{
    Assert.That(Crit().Theme, Is.EqualTo("race-night"));
    Assert.That(RaceTheme.For("race-night").fog, Is.EqualTo(RaceTheme.For("blue-hour").fog));
}
```

- [ ] **Step 3: Run `python3 -m unittest discover -s assets/source/route-kit -p 'test_import_route.py'`.** Expected: the theme test FAILS.
- [ ] **Step 4: Add the look.** Start from `blue-hour`; set `'farther': 'buildings'`. Sky: crescent moon, clouds, two tower layers around the full 360 degrees (hazier and lighter when farther), about a third ringed with a flat disc platform, a few lit windows on the near layer. Road: grid lines in a dim blue, across every 6 m and along at ±`half`/3, lifted below the lane dashes. Add `"race-night"` to `RaceTheme.For` with `blue-hour`'s values.
- [ ] **Step 5: Set Crit's theme to `race-night` in the three JSON files and rebuild.**

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \
  --python assets/source/route-kit/build_route.py -- assets/source/route-crit/v1 assets/runtime/route-crit/v1
```

Expected: exit 0; `git diff --stat` shows no change to `layout.json`.
- [ ] **Step 6: Run `ArtSync.Sync`, the route kit tests, the EditMode tests and `npm test`.** Expected: all pass.
- [ ] **Step 7: Build, capture the same five places, compare with "before".** Skyline reads above the shops; rider stands out from the grid.
- [ ] **Step 8: Commit** `Give Crit its own sky and grid road`.

### Task 2: Lantern railing, poles and cables

**Files:**
- Modify: `unity/BadDogRace/Assets/Race/RaceNightTheme.cs` (`AddBarriers`, `AddStrings`)

**Interfaces:**
- Produces: `AddBarriers` builds the railing under the same names; `AddCables(RouteScenery)` replaces `AddStrings`.

- [ ] **Step 1: Railing.** Dark posts every 2.5 m (the gap test needs a vertex within 1.5 m of every point of each edge), two rails, a warm lantern on every fourth post. Lanterns are a glow mesh named `lantern lights` in the `barriers` group.
- [ ] **Step 2: Cables.** A utility pole every 36 m on alternating sides, with a crossarm; two sagging cables to the next pole, crossing the road and staying above `Overhead`. Keep the existing landmark, Speed Trap and on-road exclusions.
- [ ] **Step 3: Run the EditMode tests.** Expected: pass, including the barrier, clearance and Reduce Motion tests.
- [ ] **Step 4: Build, capture, look.** Commit `Line Crit with lantern railing and cables`.

### Task 3: Neon shopfronts

**Files:**
- Create: `unity/BadDogRace/Assets/Race/NeonShopfront.cs` (and its `.meta`)
- Modify: `unity/BadDogRace/Assets/Race/RaceNightTheme.cs` (`AddShopfronts`)

**Interfaces:**
- Produces: `static void NeonShopfront.Build(SceneryMesh body, SceneryMesh lights, Pose pose, float side, float height, System.Random random)`, with `const float Wide = 8f, Deep = 3f, Reach = 1f`. `pose` is the block's centre at road height, `side` is -1 left or 1 right of the road, `Reach` is how far anything sticks out from the front.

- [ ] **Step 1: One shop.** Wall and roof edge; striped awning with a lit front edge (pink or cyan); framed warm windows; an air conditioner on some roofs; vines or plant pots on some; on most, a neon sign on a bracket, facing back along the road: fish, cup, paw or ice cream, built from `Bar` and `Disc`. At most 150 triangles per shop.
- [ ] **Step 2: The street.** A shop every 10 m on both sides for the whole lap (drop the every-other-100 m rule). Add `Reach` to the road and camera clearance checks.
- [ ] **Step 3: Pavement and reflections.** Where a shop stands, a dark apron from the road edge to its front, following the road's height and just below its surface, with thin color strips matching the awning and sign above. Meshes `pavement` and `reflections`.
- [ ] **Step 4: Run the EditMode tests.** Expected: pass, including `ShopfrontsKeepSpeedTrapSignsInView`, `RaceNightLeavesRoomForRidersAndTheCamera` and `RaceNightStaysWithinItsTriangleBudget`. If over budget, simplify sign and window shapes before widening the spacing.
- [ ] **Step 5: Build, capture, look for floating or sunk shops.** Commit `Fill Crit with neon shopfronts`.

### Task 4: Landmarks and review

**Files:**
- Modify: `unity/BadDogRace/Assets/Race/RaceNightTheme.cs` (landmark colors), `.claude/skills/build-track/SKILL.md` (`race-night` row), `docs/unity-build.md` (Route scenery)

- [ ] **Step 1: Recolor arch, footbridge, floodlights and grandstands** to the street's palette, with no shape changes.
- [ ] **Step 2: Update the two docs:** what `race-night` now builds and that it has its own look.
- [ ] **Step 3: Full check.** `ArtSync.Sync`, route kit tests, EditMode tests, `npm test`, `BuildMac`. Capture each landmark about 30 m before it, each Speed Trap from its braking point, and one `-raceReducedMotion` shot.
- [ ] **Step 4: Show the user before and after pictures** and report that phone frame rate is unmeasured. Commit `Match Crit's landmarks to Neon Alley`.
