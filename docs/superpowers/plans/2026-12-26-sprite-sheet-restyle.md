# Sprite Sheet Restyle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the Low Tide and Drive-In Dusk models look like the two sprite sheets.

**Architecture:** Change only the shapes and colors built by `LowTideTheme` and `DriveInTheme`, using the `SceneryMesh` helpers. Public behavior, group names and placement stay as they are.

**Tech Stack:** Unity 6000.7.1f1, C#, EditMode tests.

**Spec:** [sprite-sheet-restyle-design.md](../specs/2026-12-26-sprite-sheet-restyle-design.md). Sprites: `assets/source/track-sprites/`.

## Global Constraints

- Vertex colors only. No textures, outlines or new packages; the sheets do not ship.
- At most 100,000 triangles of scenery at once.
- Nothing on the road or in the camera's path (`RouteScenery.Overhead` = 5.6 m). Speed Trap signs stay visible.
- Group names (`railings`, `beach huts`, `beach grass`, `boats`, `gulls`, `posts`, `cacti`, `rocks`, `tumbleweeds`, `dust`) and mesh names stay.
- Roadside pieces stay within `place.radius` of `place.pose`.
- Reduce Motion behaves as now. Nothing flashes.
- No new tests (looks only). Existing tests must pass unchanged.

## Review Focus

- Wider roadside pieces (hut steps, cactus rocks) reaching onto the road on tight turns: the clearance test must stay green.
- Heavier grass, tumbleweeds and rocks exceeding the triangle budget on Lighthouse Road: the budget test must stay green.
- Pieces floating above falling ground: every standing piece reaches down by `RouteScenery.Deep`.
- One-sided faces vanishing from some angles: thin parts are two-sided or use `Facing`.
- Lighter colors washing out under the sunset or morning light: judged in screenshots.

---

### Task 1: Baseline

- [x] Run EditMode tests; record the pass count.
- [x] Build the Mac player and capture each changed model on Lighthouse Road, Dog Bone, Rattlesnake and Tailspin with `-raceTrack <id> -raceClip <meters>`.

### Task 2: Low Tide

**Files:** Modify `unity/BadDogRace/Assets/Race/LowTideTheme.cs`

- [x] Lighthouse rock rust-orange with a green top and tufts; purple-blue cottage roof; warmer lantern under a red dome.
- [x] Pier and wheel: purple frame and legs, teal spokes, rounded gondolas in red, yellow, teal, green; star on the hub.
- [x] Huts: level stripes, stilts, front steps, white trim, purple-blue roof, life ring on some.
- [x] Railings: chunkier posts with caps, thicker rails.
- [x] Grass: broad bright green blades from small orange rocks.
- [x] Boats: cream sails with a red stripe, navy hull band.
- [x] Gulls: purple-gray wingtips, brighter yellow beak.
- [x] Cliff tunnel: rust-orange rock, green cap and tufts.
- [x] Run tests, expect the baseline count with 0 failures. Commit.

### Task 3: Drive-In Dusk

**Files:** Modify `unity/BadDogRace/Assets/Race/DriveInTheme.cs`

- [x] Arch and boulders: brighter orange facets, green tufts at the feet.
- [x] Saguaros: brighter green, rocks and grass at the base.
- [x] Tumbleweeds: golden orange, woven in rings.
- [x] Screen: blank cream, three hanging lamps, A-frame legs (remove its bone, dots and neon string); rounder teal and pink cars.
- [x] Fuel stop: teal and pink neon canopy, red pumps with hoses, red kiosk roof, yellow windows.
- [x] Sign: two posts, rounded cyan frame, pink bone.
- [x] Trestle: orange timber, K braces.
- [x] Run tests, expect 0 failures. Commit.

### Task 4: Verify and record

- [x] Rebuild the player, capture the same spots, compare each with its sprite and fix what does not read.
- [x] Save before/after images in `.github/pr-evidence/`.
- [x] Run tests once more. Fresh review of the branch diff. Commit.
