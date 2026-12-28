# Draft envelope trail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In a Race, wrap the leader's trail around a rider who is drafting, in pairs that include the Dog.

**Architecture:** The app adds each rider's `draft` (from `raceSim`) to the frame. A new Unity component, `DraftEnvelope`, draws two strands from the leader's rear wheel past both sides of the follower. `RaceDirector` picks the pairs and drives it.

**Tech Stack:** TypeScript (Expo), Unity 6000.7.1f1 C#, NUnit EditMode tests.

**Spec:** [draft envelope design](../specs/2026-12-28-draft-envelope-trail-design.md)

## Global Constraints

- No change to `src/racing/`: how the Draft works stays the same.
- No new Trail items, art, thumbnails or dependencies.
- No envelope between two rivals.
- Protocol `v` stays `2`: the new field is optional, and a missing value reads as `0`.
- With reduced motion the envelope shows and does not animate.
- Domain words from `GLOSSARY.md`. Made-up Rides only in evidence.

## Review Focus

- The Dog has no Trail equipped: its strands use the Dog's rim color `(0.33, 0.87, 0.94)`.
- A loop's lap boundary: the leader just over the line is still found (`RivalPlacement.Gap` with `lap`).
- A rival hidden for being in front of the lens, or faded out: no envelope on that pair.
- A new rig message with a different number of rivals: no envelope or mesh left behind.
- A tight bend at the longest Slipstream gap: strands stay near the road and never cross the follower.

---

### Task 1: The frame carries the Draft

**Files:** `src/race/protocol.ts` (`RivalFrame`, `FrameMsg`), `src/app/RaceScreen.tsx` (`frame()`), `unity/BadDogRace/Assets/Race/RaceFrame.cs`; test `unity/BadDogRace/Assets/Tests/EditMode/DraftEnvelopeTests.cs`.

**Produces:** `draft?: number` in TS; `public float draft;` on `RaceFrame` (the Dog's) and `RivalFrame`: the share of air drag saved, `0` when not drafting.

- [ ] Write `Frame_CarriesEachRidersDraft`: `JsonUtility.FromJson<RaceFrame>("{\"draft\":0.3,\"rivals\":[{\"draft\":0.2}]}")` gives `draft == 0.3f` and `rivals[0].draft == 0.2f`.
- [ ] Add the fields. `frame()` sends `me.draft` and each racer's `x.draft`. `FrameBuffer` already takes both from the newer frame.
- [ ] `npm run typecheck && npm test`: passes. Commit.

### Task 2: The envelope

**Files:** create `unity/BadDogRace/Assets/Race/DraftEnvelope.cs` (and `.meta`); modify `RaceDirector.cs`, `Rider.cs`; test `DraftEnvelopeTests.cs`.

**Interfaces (on `DraftEnvelope : MonoBehaviour`):**

- `static float Strength(float draft)`: `0` unless `draft > 0.005f` (so NaN is `0`); otherwise from `0.35` up to `1` at `0.38` and above.
- `static int Leader(Pack.Spot[] riders, int follower, float lap)`: index of the nearest rider ahead who is `present`, not `down`, not `wide` unless at least `2.04` m ahead and, when `hasLateral`, less than `1` m sideways, as `raceSim` does. `-1` if none, or if the follower is `wide` or `down`.
- `static void Strands(Pose leaderWheel, Pose follower, float half, Func<float, Vector3> road, Vector3[] left, Vector3[] right)`: fills both, running from the leader's wheel along the road between the riders (`road(0)` at the follower, `road(1)` at the wheel), opening to `half` beside the follower and carrying on straight back behind them at that width.
- `static DraftEnvelope Build(Transform parent)` and `void Show(Pose leaderWheel, Pose follower, Func<float, Vector3> road, Color color, float strength, bool reducedMotion)`; `strength` `0` fades it out.
- `Rider` gains `Pose TrailPose` (the `socket_trail` position and the rider's rotation; the rider's own position if the bike has no socket) and `Color TrailColor`.

- [ ] Write failing tests. Riders travel `+Z`; leader wheel at `(0,0,10)`, follower at the origin, `half = 0.8f`:
  - `Strands_StartAtTheLeadersWheel`: `left[0]` and `right[0]` equal the wheel.
  - `Strands_PassBothSidesOfTheFollower`: at the point nearest `z = 0`, `left.x <= -0.7f` and `right.x >= 0.7f`.
  - `Strands_EndBehindTheFollower`: both last points have `z < 0`.
  - `Strands_RunStraightBackWithoutClosingIn`: both last points are as far out as beside the follower.
  - `Strands_NeverCrossToTheOtherSide`: every `left.x <= 0` and `right.x >= 0`.
  - `Strength_FollowsTheWattsSaved`: `0 -> 0`, `NaN -> 0`, `0.01 -> ≥0.35`, `0.19 < 0.38`, `0.45 -> 1`.
  - `Leader_IsTheNearestRiderInLine`: nearest ahead wins; a `wide` rider less than `2.04` m ahead, or a `down`, absent or `1.2` m sideways rider, is skipped, and one `0.8` m sideways is not; a `wide` follower gets `-1`; on a `400` m lap a leader at `2` is found from a follower at `398`.
- [ ] Run the Unity EditMode tests (`docs/unity-build.md`). Expected: compile failure on `DraftEnvelope`.
- [ ] Implement `DraftEnvelope`. Follow `RideAir` for the mesh and material (`RaceLook.Make`, outline `0`, both windings, destroy in `OnDestroy`). Strands are thin and low, about wheel to saddle height. A shimmer moves back along them unless `reducedMotion`. Fade in and out over about `0.3` s.
- [ ] Rivals get a Trail: in `RaceDirector`, pass `new RaceMessages.Part { id = "plain", color = r.tint }` to `Rider.Build`. The `default` case of `TrailEffect.Draw` already draws it.
- [ ] In `RaceDirector.Update`, after riders are placed: one envelope for each follower index (`0` the Dog). Show it when `f.inLine`, `Leader` finds someone, follower or leader is the Dog, both riders are active, and no Spill or snap is in progress. Strength is the follower's `Strength(draft)`; color is the leader's `TrailColor`. With no valid pair, call `Show` with strength `0`: it fades from the last poses and color it stored, and no rider is read at index `-1`.
- [ ] Destroy and rebuild the envelopes in `GatherPack`, so a new rig with fewer rivals leaves none behind.
- [ ] Run EditMode tests: all pass. Commit.

### Task 3: Build and check in the web build

- [ ] `ArtSync.Sync`, then `RaceBuild.BuildWebGL` (`docs/unity-build.md`).
- [ ] Add a browser journey for the envelope to `.claude/skills/verify-project/features/`.
- [ ] Run it in Chrome: both directions, a bend, moving out wide, a Spill, a Slipstream Card, reduced motion. Tune width, spread and brightness against the chase camera.
- [ ] Before and after screenshots per `.github/pr-evidence/README.md`. `npm run check`: passes. Commit.
