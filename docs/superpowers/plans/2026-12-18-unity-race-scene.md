# Unity Race Scene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Ride screen's 2D race strip with an embedded Unity 3D chase-cam view of a looped Furnace District track. Your Rig-assembled Dog rides it, and during Challenges your rival joins you on the track.

**Architecture:** The TypeScript sim stays the single source of truth. A pure track-progress module turns Ride state into track positions. A versioned JSON protocol sends them at 10 Hz to a Unity view mounted once at the app root through `@azesmway/react-native-unity`. Unity only renders: it interpolates frames, assembles Rigs from catalog IDs, and drives the camera and effects. Web, and any Unity failure, fall back to the existing 2D strip.

**Tech Stack:** Expo SDK 58 dev builds (`expo-dev-client`), React Native 0.88, TypeScript, vitest; Unity 6.3 LTS (URP, Unity Test Framework); `@azesmway/react-native-unity` 1.1.x; Blender (headless Python) driven by GPT 6.3 Astra.

**Spec:** `docs/superpowers/specs/2026-12-18-unity-race-scene-design.md`

## Global Constraints

- **Precondition:** another session's Surge → Shortcut rewrite (`openShortcut`, `takeShortcut`, `onShortcut`, `ChallengeState.shortcuts/active/taken`) must be **committed** before Task 2 starts. Do not stage or commit files you did not create.
- Unity never decides race outcomes, distances or Shortcut timing. It only displays TS state (ADR 0001).
- Telemetry and controls stay in React Native, drawn above the race view, in both orientations.
- Target: steady 60 fps on a mid-range phone. Reduced motion means no camera shake, no FOV kick, fewer particles.
- One Unity runtime per app process. Never call `Application.Quit` or unload the player. A Unity failure is permanent for the app session and switches to the 2D strip.
- One lap = **10 ridden minutes** at target. A 45-minute Ride shows about 4–5 laps.
- Regular rivals are rim-lit violet `#AC8AFF`. The Boss is Furnace orange `#FFA45E`.
- Rig item IDs are the existing catalog IDs (`src/progression/catalog.ts`).
- Art: plum keyline outline, flat toon shading, cyan rim light, low poly, no photorealism. Furnace District = orange-lit industrial blocks, tunnels, rhythmic machinery.
- Assets: scripts at `assets/source/<asset-id>/v1/build.py` with `preview.png`. FBX exports at `assets/runtime/<asset-id>/v1/`. Metadata: ID, revision, role, bounds, sockets, palette roles, provenance "Blender script by GPT 6.3 Astra".
- Blender CLI: `/Applications/Blender.app/Contents/MacOS/Blender --background --python <script>`.
- Asset tasks (5, 6, 8) are delegated to GPT 6.3 Astra (`delegate_task`, Codex provider, model `gpt-6.3-astra`).

## Review Focus

1. **Phase boundaries.** When a Challenge starts or ends, the sim resets `dogDist`/`rivalDist` to 0. The Dog must not jump or move backward on the track. Tested in Task 2.
2. **A large rival gap** (a rival 300 m ahead, or a Boss far behind) must stay drawn within a visible range while the HUD shows the true gap. Tested in Task 7 (`RivalPlacement` EditMode test).
3. **Unity dies mid-Ride** after `ready`: the Ride keeps running on the 2D strip for the rest of the session and never tries Unity again. Tested in Task 4.
4. **A Shortcut window closes untaken:** the status goes back to `none` and the lane entrance shuts. Tested in Task 2 (status) and Task 7 (lane despawn).
5. **A Rig with empty slots or unmodeled items** (`head: null`, `husky`, `violet-aero`): it renders with placeholders and nothing crashes. Tested in Task 3 (encoding nulls and colors) and Task 9 (`RigManifest` fallback test).

---

### Task 0 (user): install Unity

- [ ] User installs Unity Hub (`brew install --cask unity-hub`), signs in, and adds **Unity 6.3 LTS** with the **iOS Build Support** and **Android Build Support** modules (SDK/NDK/OpenJDK included).
- [ ] Confirm the editor binary exists: `ls "/Applications/Unity/Hub/Editor/"` lists a `6000.3.*` folder.

### Task 1: integration spike (go/no-go gate)

Proves that the bridge works on Expo 58 / RN 0.88 in dev builds on iOS and Android, with the view mounted at the app root and RN UI drawn on top. **If any step can't be made to work, stop and report to the user. Don't start Task 2.**

**Files:**
- Modify: `package.json` (add `@azesmway/react-native-unity`, `expo-dev-client`), `app.json` (plugins: `"@azesmway/react-native-unity"`, `expo-dev-client`), `.gitignore` (add `ios/`, `android/`, `unity/builds/`, `unity/BadDogRace/{Library,Temp,Logs,obj,UserSettings,Build*}/`)
- Create: `unity/BadDogRace/` (Unity 6.3 URP project), `unity/BadDogRace/Assets/Scripts/RaceBridge.cs`, the bridge package's `unity/` helper files copied into `Assets/` per its README, `docs/unity-build.md` (export steps)

**Interfaces:**
- Produces: a GameObject named **`RaceBridge`** with the public method `void OnMessage(string json)`. Unity → RN messages go through the platform helpers in the README (`NativeAPI.sendMessageToMobileApp` on iOS, `ReactNativeUnityViewManager.sendMessageToMobileApp` on Android), wrapped as `RaceBridge.Send(string json)`.

- [ ] **Step 1:** Install packages with `npx expo install expo-dev-client @azesmway/react-native-unity`, add the plugins to `app.json`, update `.gitignore`.
- [ ] **Step 2:** Create the Unity project `unity/BadDogRace` (URP template). The scene `Race` holds a spinning cube and `RaceBridge`. On `Start` it sends `{"v":1,"type":"ready"}`. `OnMessage` changes the cube's color to the `color` field of the received JSON.
- [ ] **Step 3:** Export Android to `unity/builds/android` and remove the `<intent-filter>` from `unityLibrary/src/main/AndroidManifest.xml`. Export iOS to a folder outside the repo. Then, in Xcode, set Data → target membership UnityFramework and `NativeCallProxy.h` → Public, build `UnityFramework.framework` into `unity/builds/ios`. Also build the device+simulator XCFramework per the README's "iOS Simulator support". Record every step in `docs/unity-build.md`.
- [ ] **Step 4:** Temporarily mount `<UnityView style={{ flex: 1 }}>` behind the screens in `App.tsx` (absolute fill, a non-zero size from first render, because iOS crashes on a zero size). Post a color on a button press, and log `onUnityMessage`.
- [ ] **Step 5:** Run `npx expo run:ios` (simulator) and `npx expo run:android`. Expected: the cube renders behind the RN UI, `ready` is logged, the button changes the cube color, RN text is drawn above Unity, and rotating the device keeps Unity alive. On Android, check that the system nav bar isn't hidden (if it is, set `Screen.fullScreen = false` in `RaceBridge.Start`).
- [ ] **Step 6:** Remove the temporary App.tsx test code, keep packages, config and the Unity project, then commit: `git commit -m "Embed a Unity view in the Expo dev build"`.

### Task 2: track progress (pure TS)

**Files:**
- Create: `src/race/trackProgress.ts`, `src/race/trackProgress.test.ts`

**Interfaces:**
- Consumes: `ChallengeState`, `openShortcut`, `onShortcut` from `src/game/challengeSim.ts`
- Produces:
  ```ts
  export const track = { minutesPerLap: 10, lapMeters: 1200, gapScale: 8 } as const // lapMeters, gapScale: tune in Task 7
  export type TrackState = { dogMeters: number }
  export const startTrack = (): TrackState
  /** Advances the Dog. speedFactor = 1 outside Challenges. */
  export function advanceTrack(prev: TrackState, deltaMinutes: number, speedFactor: number): TrackState
  /** Per-tick Dog speed from consecutive sim states: (after.dogDist - before.dogDist) / (after.t - before.t); 1 if dt is 0. */
  export function challengeSpeed(before: ChallengeState, after: ChallengeState): number
  export function rivalMeters(state: TrackState, s: ChallengeState): number // dogMeters + (rivalDist - dogDist) * gapScale
  export const lapOf = (dogMeters: number): number // 1-based
  export const lapsExpected = (rideMinutes: number): number // Math.round(rideMinutes / minutesPerLap), min 1
  export type ShortcutView = { shortcut: 'none' | 'open' | 'riding'; remainingS: number }
  export function shortcutView(s: ChallengeState | null): ShortcutView // riding → active.until - t; open → closesAt - t
  ```

- [ ] **Step 1: Write failing tests** in `trackProgress.test.ts`:
  - `rides one lap per 10 minutes at target`: advancing 100 ticks of `0.1` min with factor 1 → `lapOf(dogMeters) === 2` and `dogMeters ≈ 1200`.
  - `a 45 minute Ride shows 4 to 5 laps`: `lapsExpected(45)` is 4 or 5 (`toBeGreaterThanOrEqual(4)`, `toBeLessThanOrEqual(5)`).
  - `never moves backward across a Challenge boundary`: run a Challenge with `stepChallenge`, then advance one recovery tick with factor 1. `dogMeters` is strictly increasing over the sequence, even though a new `createChallenge` resets `dogDist` to 0.
  - `holding a Shortcut moves faster than riding the Plan`: `challengeSpeed` across a tick on a held Shortcut is greater than across a tick with no Shortcut.
  - `rival gap uses the sim difference`: with `dogDist 10, rivalDist 12`, `rivalMeters` = `dogMeters + 16`.
  - `Shortcut view`: before `opensAt` → `none`; inside the window → `open` with `remainingS = closesAt - t`; after `takeShortcut` → `riding` with `remainingS = active.until - t`; **window passed untaken → `none`**; `null` challenge → `none`, `0`.
- [ ] **Step 2:** Run `npx vitest run src/race/trackProgress.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the interface above.
- [ ] **Step 4:** Run `npx vitest run src/race`. Expected: PASS. Run `npm run typecheck`. Expected: no errors.
- [ ] **Step 5:** Commit `src/race/trackProgress*` ("Add track progress for the race scene").

### Task 3: message protocol (pure TS)

**Files:**
- Create: `src/race/protocol.ts`, `src/race/protocol.test.ts`

**Interfaces:**
- Consumes: `Rig` (`src/progression/rig.ts`), `item()` (`catalog.ts`), `PlannedChallenge` (`src/app/ridePlan.ts`), `ShortcutView` (Task 2)
- Produces:
  ```ts
  export type RacePhase = 'warmup' | 'challenge' | 'recovery' | 'cooldown'
  export type RigPart = { id: string; color: string } | null
  export type RigMsg = { v: 1; type: 'rig'; dog: RigPart; bike: RigPart; head: RigPart; neck: RigPart; trail: RigPart;
    rival: { dog: RigPart; bike: RigPart; tint: string } | null }
  export type FrameMsg = { v: 1; type: 'frame'; phase: RacePhase; dogMeters: number; rivalMeters: number | null;
    cadence: number; effort: number; shortcut: 'none' | 'open' | 'riding'; shortcutRemainingS: number; reducedMotion: boolean }
  export type FromUnity = { type: 'ready' } | { type: 'error'; message: string }
  export function rigMessage(rig: Rig, rival: PlannedChallenge | null): RigMsg
  export const rivalRig: (c: PlannedChallenge) => { dog: string; bike: string; tint: string }
    // regular: greyhound + alley-cruiser, '#AC8AFF'; Boss: husky + furnace-track, '#FFA45E'
  export const encode = (m: RigMsg | FrameMsg): string // JSON.stringify
  export function decode(raw: string): FromUnity | null // null for malformed JSON, wrong v, unknown type
  ```

- [ ] **Step 1: Write failing tests:**
  - `encodes a Rig with empty slots`: rig `{ dog:'terrier', bike:'coral-bmx', head:null, neck:'red-bandana', trail:null }` → `head: null`, `neck: { id:'red-bandana', color:'#FF5A6E' }`.
  - `Boss rival is husky in Furnace orange`: `rivalRig(boss).tint === '#FFA45E'`. A regular rival → `'#AC8AFF'`.
  - `decodes ready and error`; `decode('not json')`, `decode('{"v":2,"type":"ready"}')` and `decode('{"v":1,"type":"dance"}')` → `null`.
  - `frame round-trips`: `JSON.parse(encode(frame))` deep-equals `frame`.
- [ ] **Step 2:** Run `npx vitest run src/race/protocol.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run src/race`. Expected: PASS.
- [ ] **Step 5:** Commit ("Add the race scene message protocol").

### Task 4: RaceView, root host and fallback

**Files:**
- Create: `src/race/rendererState.ts`, `src/race/rendererState.test.ts`, `src/race/RaceHost.tsx` (context + provider), `src/race/UnityLayer.native.tsx`, `src/race/UnityLayer.web.tsx` (renders `null`), `src/race/RaceStrip2D.tsx` (today's strip, moved out of `RideScreen`), `src/race/RaceView.tsx`
- Modify: `App.tsx` (wrap in `RaceHostProvider` and render `<UnityLayer />` behind the screens), `src/app/RideScreen.tsx` (track state per tick, send `rig` and `frame`, render `RaceView` and a `Lap n / ~N` label)

**Interfaces:**
- Consumes: Tasks 2 and 3; `RaceBridge.OnMessage` (Task 1)
- Produces:
  ```ts
  export type Renderer = { mode: 'loading' | 'unity' | 'fallback'; startedAt: number }
  export const readyTimeoutMs = 10_000
  export function nextRenderer(r: Renderer, e: { type: 'ready' } | { type: 'error' } | { type: 'tick'; now: number } | { type: 'unavailable' }): Renderer
  // RaceHost context
  export type RaceHost = { renderer: Renderer['mode']; visible: boolean; setVisible(v: boolean): void; send(m: RigMsg | FrameMsg): void }
  export const useRaceHost: () => RaceHost
  ```

- [ ] **Step 1: Write failing tests** in `rendererState.test.ts`:
  - `ready → unity`.
  - `no ready within 10 s → fallback`: tick at `startedAt + 10_001` while loading → `fallback`.
  - **`error after ready → fallback, and a later ready does not bring Unity back`.**
  - `unavailable (web) → fallback immediately`.
- [ ] **Step 2:** Run `npx vitest run src/race/rendererState.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `nextRenderer`.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Build the host and view:
  - `UnityLayer.native` is an absolute-fill `UnityView` (opacity 0 when not visible, never unmounted) that posts to `RaceBridge`/`OnMessage`, and feeds `decode()` results into `nextRenderer`.
  - `RaceView` renders a transparent area (a hole the Unity layer shows through) when `renderer === 'unity'`, otherwise `RaceStrip2D`.
  - `RideScreen` keeps a `TrackState` ref, advances it in the existing interval (Challenge ticks use `challengeSpeed(before, after)`), sends `rig` at Ride start and at each Challenge start/end (rival `null` outside Challenges), and sends `frame` every tick. `cadence` = `s.cadence` in Challenges, 85 otherwise. `effort` = `power / planWatts`, or 0.7 outside Challenges.
- [ ] **Step 6:** Run `npm test && npm run typecheck`. Expected: PASS. In the web demo (`npx expo start --web`), the 2D strip still works with keyboard controls and the Lap label shows.
- [ ] **Step 7:** Commit ("Host the Unity race view with a 2D fallback").

### Task 5: Furnace District concept render (Astra) → user gate

Delegate to GPT 6.3 Astra. Its brief must include the spec's Track section, the Global Constraints art lines, and the reference images in `assets/source/neon-alley-v1/`.

- [ ] **Step 1:** Astra writes `assets/source/track-furnace/v1/concept.py`: a blockout of the loop (tunnel, foundry mouth, conveyor bridge, chimney stacks, rail yard straight, start/finish gantry) with toon materials and outline. It renders two PNGs: `concept-overview.png` (top-down 3/4) and `concept-chase.png` (chase-cam height, entering the tunnel).
- [ ] **Step 2:** Verify that `Blender --background --python concept.py` regenerates both PNGs.
- [ ] **Step 3:** Commit, then **show both PNGs to the user and wait for approval** before Task 6. Riders (Task 8) may start now.

### Task 6: track assets (Astra)

**Files:**
- Create: `assets/source/track-furnace/v1/build.py`, `preview.png`, `meta.json`; `assets/runtime/track-furnace/v1/track.fbx`, `shortcut-lane.fbx`, `racing-line.json`

**Interfaces:**
- Produces: `racing-line.json` = `{ "closed": true, "lengthMeters": number, "points": [[x,y,z], …] }` (Unity units, Y up, ≥ 200 points, evenly spaced). The `shortcut-lane.fbx` piece is 20 m long along +Z, with empties `lane_entry`/`lane_exit`, so Unity can repeat it to any length. `meta.json` per Global Constraints.

- [ ] **Step 1:** Astra builds the approved concept into game meshes. Budget: ≤ 60k triangles for the whole track, a 512 px palette texture or vertex colors only.
- [ ] **Step 2:** Verify: re-running `build.py` reproduces the files. `racing-line.json` is closed (first point ≈ last), and `lengthMeters` matches the summed segment lengths within 1%.
- [ ] **Step 3:** Set `track.lapMeters` in `src/race/trackProgress.ts` to `lengthMeters` (rounded), and update the Task 2 test that asserts 1200 to use `track.lapMeters`. Run `npx vitest run src/race`. Expected: PASS.
- [ ] **Step 4:** Commit ("Add Furnace District track assets").

### Task 7: Unity race scene

**Files:**
- Create in `unity/BadDogRace/Assets/`: `Race/SplinePath.cs`, `Race/RivalPlacement.cs`, `Race/FrameBuffer.cs`, `Race/ChaseCamera.cs`, `Race/ShortcutLane.cs`, `Race/RaceDirector.cs` (owns the frame → transforms mapping, called by `RaceBridge`), `Tests/EditMode/RaceTests.cs`; import the Task 6 FBX files and `racing-line.json` under `Art/Track/`

**Interfaces:**
- Consumes: protocol messages (Task 3), track assets (Task 6)
- Produces:
  ```csharp
  class SplinePath { SplinePath(Vector3[] points); float Length; Pose PoseAt(float meters); } // wraps meters modulo Length
  static class RivalPlacement { const float VisibleRange = 40f; static float Clamp(float dogMeters, float rivalMeters); }
  class FrameBuffer { void Push(Frame f, float receivedAt); Frame Sample(float now); } // interpolates 100 ms behind
  ```

- [ ] **Step 1: Write failing EditMode tests** in `RaceTests.cs`:
  - `PoseAt_WrapsPastOneLap`: `PoseAt(Length + 5)` ≈ `PoseAt(5)`.
  - **`Clamp_FarRival_StaysInVisibleRange`**: dog 100, rival 400 → 140; dog 100, rival −250 → 60; rival 110 → 110.
  - `Sample_InterpolatesBetweenFrames`: frames at 0 s (0 m) and 0.1 s (10 m) → sample at 0.15 s gives 5 m.
- [ ] **Step 2:** Run the tests: `"/Applications/Unity/Hub/Editor/6000.3.*/Unity.app/Contents/MacOS/Unity" -batchmode -projectPath unity/BadDogRace -runTests -testPlatform EditMode -testResults /tmp/results.xml`. Expected: FAIL.
- [ ] **Step 3:** Implement the three classes.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Build the scene behavior:
  - `RaceDirector` places the Dog (placeholder capsule until Task 9) at `PoseAt(sample.dogMeters)`, and the rival at `PoseAt(Clamp(...))`. The rival appears level with the Dog when `rivalMeters` turns non-null, then slides off and fades over 1 s when it turns null.
  - `ChaseCamera`: 6 m behind, 2.5 m up, looking 8 m ahead, smoothed. On `riding`, an FOV kick of +8° and speed lines, both skipped when `reducedMotion`.
  - `ShortcutLane`: on `open`, it spawns the entrance 25 m ahead. On `riding`, it places the entrance at the Dog and repeats lane pieces to `shortcutRemainingS × current speed`, then rejoins. **When `open` → `none` without `riding`, the gate shuts and the lane fades.**
  - Furnace lighting: orange sodium near the road, cool haze in the distance, toon and outline shader.
- [ ] **Step 6:** Re-export both platforms per `docs/unity-build.md`, run `npx expo run:ios`, and ride a demo Ride. Expected: the Dog laps smoothly, the rival appears and leaves with each Challenge, a Shortcut opens a lane and taking it moves the Dog into it, and the lap label matches what's shown.
- [ ] **Step 7:** Commit ("Add the Furnace District race scene in Unity").

### Task 8: rider assets (Astra)

Can run in parallel with Tasks 5–7.

**Files:**
- Create, per asset, `assets/source/<id>/v1/{build.py,preview.png,meta.json}` and `assets/runtime/<id>/v1/<id>.fbx`, for these IDs: `dog-terrier`, `dog-greyhound`, `bike-coral-bmx`, `bike-alley-cruiser`, `bike-paper-fixie`, `head-visor-cap`, `head-neon-goggles`, `neck-red-bandana`, `neck-bell-collar`, and placeholders `placeholder-bike`, `placeholder-head`, `placeholder-neck`

**Interfaces:**
- Produces:
  - Dogs have empties `socket_head`, `socket_neck`, `seat_anchor`, `paw_left`, `paw_right`, and an action `pedal` (one crank revolution, looping, 24 frames).
  - Bikes have empties `saddle`, `bars`, `crank_center`, `wheel_front`, `wheel_rear`, `socket_trail`, and an action `crank` (one revolution).
  - Accessories have their origin at the attach point.
  - The Terrier matches `assets/source/neon-alley-v1/{portrait,ride}.png`, and the Coral BMX matches `bike.png`.
  - Budget: ≤ 6k triangles per Dog, ≤ 4k per bike, ≤ 800 per accessory.

- [ ] **Step 1:** Astra builds the assets. **Every Dog fits every bike** with a shared `seat_anchor`→`saddle` offset convention, documented in each `meta.json`.
- [ ] **Step 2:** Verify that re-running each `build.py` regenerates its files. Astra renders `assets/source/riders/v1/fit-check.png`, a 2 × 3 grid of every Dog on every bike, each wearing one head and one neck item.
- [ ] **Step 3:** Show `fit-check.png` to the user, then commit ("Add starter rider, bike and accessory models").

### Task 9: Rig assembly, trails and placeholders in Unity

**Files:**
- Create: `unity/BadDogRace/Assets/Race/RigManifest.cs` (catalog ID → prefab), `Race/RigAssembler.cs`, `Race/TrailEffect.cs`; prefabs from the Task 8 FBX files; add tests to `Tests/EditMode/RaceTests.cs`

**Interfaces:**
- Consumes: `RigMsg` (Task 3), Task 8 sockets
- Produces: `RigManifest.Resolve(string slot, string id) → (GameObject prefab, bool isPlaceholder)`. Unmodeled Dogs use the Terrier, other unmodeled items use their slot's placeholder, and `null` yields nothing.

- [ ] **Step 1: Write failing EditMode tests:**
  - `Resolve_ModeledItem`: (`bike`, `coral-bmx`) → not a placeholder.
  - **`Resolve_UnmodeledItems_UsePlaceholders`**: (`dog`, `husky`) → Terrier, placeholder; (`bike`, `violet-aero`) → `placeholder-bike`; (`trail`, `aurora-trail`) → the trail effect, which is never null.
  - `Resolve_NullSlot_ReturnsNothing`.
- [ ] **Step 2:** Run the Unity EditMode tests. Expected: FAIL.
- [ ] **Step 3:** Implement. `RigAssembler` builds the rider from a `rig` message: placeholders are tinted with the part's `color`, the rival gets a rim-light tint, the `pedal`/`crank` speed follows `cadence`, and the wheels spin with speed. `TrailEffect` is a ribbon (`cyan-streak`) or particles (`spark-trail`, plus every other trail as tinted particles), reduced under `reducedMotion`.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Re-export, then check on device: change the Rig in the Kennel and start a Ride, and the Dog matches. A Rig with a locked or unmodeled item (use the +5,000 Rep demo button) renders with placeholders.
- [ ] **Step 6:** Commit ("Assemble Rigs in the Unity race scene").

### Task 10: ADR, performance and end-to-end check

**Files:**
- Create: `docs/adr/0003-unity-race-scene-in-expo.md`
- Modify: `docs/adr/0002-expo-and-skia-not-a-game-engine.md` (add a line at the top: "Superseded for the race scene by ADR 0003.")

- [ ] **Step 1:** Write ADR 0003 in the house style (one paragraph): Expo keeps the app, menus and BLE. Unity, embedded via `@azesmway/react-native-unity`, renders the race because the race will grow into a real game. Note the costs: no web race, dev builds only, a single-maintainer bridge, and one Unity instance per session.
- [ ] **Step 2: Performance:** release build on a mid-range Android phone and an iPhone. Ride a Standard demo Ride with the Unity Profiler attached. Expected: ≥ 58 fps on average and no frame over 33 ms outside scene load. If it misses, cut the track triangle budget or the post-processing first, and record what changed.
- [ ] **Step 3: End-to-end:** a full demo Ride on both platforms in both orientations: telemetry is readable, Shortcuts work, the final Lap label equals `lapsExpected(rideMinutes)` (Standard's 71 demo minutes → 7; a real 45-minute Ride → 4–5), and the Summary is correct. Force a Unity error (a debug menu item sends an `error`), and the Ride continues on the 2D strip.
- [ ] **Step 4:** `npm test && npm run typecheck`. Expected: PASS. Commit ("Record the move to a Unity race scene").
