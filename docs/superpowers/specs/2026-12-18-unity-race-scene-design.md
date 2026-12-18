# Unity Race Scene: 3D Furnace District Track

Status: draft for approval · 2026-12-18 · builds on branch `feat/rig-rep-progression`
Supersedes the untracked three.js draft `2026-12-18-3d-track-ride-design.md` (Blue Hour, three.js), which predates the decisions below.

## Intent

Replace the flat race strip on the Ride screen with a Mario Kart-style 3D view. A chase camera follows the rider's Dog around a short looped track in the **Furnace District**. During a Challenge, the rival Dog races on the same road.

Why: the current race visual is a 150 px strip with two 2D images sliding sideways. It does not hold attention for a 45-minute Ride. The user expects the race scene to **grow into a real game**, so it is built in a game engine (Unity) from the start, embedded in the existing Expo app.

## Goals

- A short closed-loop 3D track, ridden **4–5 times in a 45-minute Ride**: one lap ≈ 10 ridden minutes at Plan pace.
- Chase camera behind and slightly above the rider's Dog.
- The rider's Dog is assembled from the **equipped Rig** (Dog + Bike + Head/Neck/Trail) out of separate 3D parts.
- **Only the Challenge rival** shares the track, and only during a Challenge. In warm-up, recovery and cool-down the Dog rides alone.
- **Shortcuts are visible on the road.** When a Shortcut opens, a side route appears ahead. Taking it sends the Dog down that route while the raised target lasts.
- 3D assets are built in Blender by GPT 6.3 Astra, from committed scripts.
- Runs on iOS and Android dev builds. Web keeps the existing 2D strip.

## Non-goals (this slice)

- Steering, or any input beyond what the Ride screen already has. The Dog follows the racing line automatically, and power is the only race input.
- A full pack of riders, physics, collisions or drafting.
- More than one track, or tracks for Blue Hour and Violet Heights.
- Unity on web.
- Modeling every catalog item (see "Asset scope").
- Changing the sim, Compliance, Grades, Rep or any progression rule.

## Anti-goals: failure even if it technically works

- **Unity decides anything.** Race results, distances and Shortcut timing come from the TypeScript sim. Unity only displays them. A Unity crash or freeze must never change a Ride's outcome (ADR 0001).
- **Telemetry gets harder to read.** Target, power, cadence, phase timer, elapsed minutes, Compliance and the controls stay in React Native, crisp and on top, in both orientations (design system spec).
- **A choppy Ride.** It must hold a steady 60 fps on a mid-range phone. A simple, smooth scene beats a detailed, stuttering one.
- **A Ride that dies with the renderer.** If Unity fails to load, the Ride continues on the 2D strip.

## Constraints

- Expo SDK 58, React Native 0.88 (New Architecture always on), React 19.3. The web demo uses keyboard controls.
- **Unity as a Library limits:** only one Unity runtime per app process. Unity keeps 80–180 MB of memory after unloading. On iOS, after `Application.Quit`, Unity cannot restart in the same session, so the app never calls it. Unity officially supports only full-screen rendering, but `@azesmway/react-native-unity` renders it inside a view.
- **Bridge library:** `@azesmway/react-native-unity` (v1.1.1, Aug 2026), which has New Architecture support and a built-in Expo config plugin. It is maintained by one person, so the integration stays thin enough to replace.
- Unity is **not installed** on this Mac. The user installs Unity Hub, signs in, and adds Unity 6.3 LTS with the iOS and Android build modules (about 10–15 GB). Unity Personal is free under $200k revenue.
- Blender is at `/Applications/Blender.app/Contents/MacOS/Blender` and runs headless.
- **Another change is in flight on this branch:** Surge is becoming **Shortcut** (`openShortcut`, `takeShortcut`, `onShortcut` in `challengeSim.ts`). This design assumes Shortcuts.
- **Neon Alley art direction:** plum keylines, flat cel-shaded color, selective neon rim light, strongest light near the viewer, distant structures fading into haze. The Furnace District direction is "orange-lit industrial blocks, tunnels, rhythmic machinery", with accent `#FFA45E`. No Furnace District art has been approved yet.
- Reduced motion (design system spec): no camera shake, fewer particles, less parallax.
- ADR 0002 ("Expo + Skia, not a game engine") is superseded by a new **ADR 0003**: Expo keeps the app, menus and Bluetooth, and Unity, embedded as a library, renders the race scene.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **Unity embedded in Expo** (`@azesmway/react-native-unity`) | Two build pipelines, dev builds only, no web race, single-maintainer bridge. In return: a real engine for lighting, particles, performance and the path to a full game. | **Chosen**, because the race will grow into a real game |
| three.js in Expo (`@react-three/fiber` + `expo-gl`) | One codebase, includes web, cheapest now. Phone performance and effects ceiling are weaker, and a growing game would outgrow it. | Rejected in favor of Unity |
| Pre-rendered Blender flythrough + 2D sprites | Cheap at runtime, but the camera can't react to the race and each Rig combination multiplies the art | Rejected |
| Fake-3D road in Skia | Keeps ADR 0002, but it isn't the Mario Kart look and doesn't use 3D models | Rejected |

## Design

### Who owns what

```
React Native (Expo)                         Unity (embedded view)
─────────────────────                       ─────────────────────
Ride timer, phases, sim  ──  rig  ────────▶ assemble Dog + rival
Track progress (pure TS) ──  frame 10 Hz ─▶ place riders on spline,
Telemetry HUD, controls                     interpolate, camera, FX
2D fallback strip        ◀── ready/error ── report load state
```

TypeScript stays the single source of truth. Unity is a display that receives state and draws it.

### Track: Furnace District loop

Proposed look, to be confirmed with a concept render before full modeling:

- A closed road loop through an orange-lit industrial block at night. Plum-dark buildings, warm sodium and molten-orange light near the road, with cool haze and a few distant chimney stacks.
- **Landmarks that tell you where you are** (4–6): a long **tunnel** with rhythmic orange light bands, a **foundry** with a glowing furnace mouth, a raised **conveyor bridge** crossing over the road, **chimney stacks** on the skyline, a **rail yard** straight, and the **start/finish gantry**.
- Wide sweeping turns only, with no hairpins, so the camera stays readable.
- **Shortcut routes:** a modular side lane (a service alley or side tunnel) that peels off the main road and rejoins it. Shortcuts open at random times in the sim, not at fixed places, so Unity spawns the side-lane entrance a short distance ahead of the Dog when one opens. The lane is a reusable piece placed along the spline, not fixed branches. Fixed branches can come later.
- Deliverables: track meshes, a **racing-line spline** (closed, ordered points) and the Shortcut lane piece.

### Mapping the Ride onto the track

The track displays existing state. Nothing feeds back into the sim.

- A pure TypeScript **track progress** function takes minutes ridden, the phase and the current Challenge state, and returns `{ dogMeters, rivalMeters | null, lap, lapsExpected, shortcut: 'none' | 'open' | 'riding' }`.
- **Dog position is continuous and only moves forward** for the whole Ride, with no jumps between phases. Each tick it advances by `lapMeters ÷ 10 × Δminutes-ridden × speedFactor`. `speedFactor` is 1 outside Challenges. During a Challenge it is the sim's per-tick Dog speed (power ÷ Plan, capped, plus Shortcut gain). At target, one lap takes 10 ridden minutes. The demo already converts its compressed seconds into minutes ridden, so laps compress by the same ratio and a demo Ride still shows about 4–5 laps. *(Builder-check call.)*
- The sim's `dogDist` and `rivalDist` restart at 0 each Challenge. Only their **difference** is used.
- **Rival position** = Dog position + (rivalDist − dogDist) × a display scale. The rival appears level with the Dog when a Challenge starts. Unity clamps how far ahead or behind the rival is drawn to a visible range, while the HUD shows the true gap. When the Challenge ends, the rival peels off to the side and fades. Regular rivals and the Boss use the same rule. *(Builder-check call.)*
- **Shortcuts are decided in TypeScript.** Unity only dresses them:
  - `open`: Unity spawns the side-lane entrance a fixed distance ahead of the Dog. If the window closes untaken, the entrance gate shuts and the lane fades.
  - `riding`: Unity turns the Dog into the lane right away, with the entrance placed so it is reached within about 1 second. The lane length is set from `shortcutRemainingS` (sent in each frame), so the Dog rejoins the main road when the sim's Shortcut ends. *(Builder-check call.)*
- The HUD shows **Lap n / ~N** with the existing telemetry.

### Message protocol (JSON strings over the bridge, versioned)

- RN → Unity
  - `{ v: 1, type: 'rig', dog, bike, head, neck, trail, rival: { dog, bike, tint } | null }`, sent at Ride start and at each Challenge start.
  - `{ v: 1, type: 'frame', phase, dogMeters, rivalMeters, cadence, effort, shortcut, shortcutRemainingS, reducedMotion }`, sent at 10 Hz. Unity interpolates between frames, so motion stays smooth at 60 fps.
- Unity → RN
  - `{ v: 1, type: 'ready' }`, `{ v: 1, type: 'error', message }`. A missing `ready` within a timeout, or any `error` (including mid-Ride, after `ready`), switches to the 2D strip **for the rest of the app session**, because Unity can't restart reliably on iOS. *(Builder-check call.)*
- Item IDs in `rig` are the existing catalog IDs (`terrier`, `coral-bmx`, …). Unity's manifest keys on them, and the catalog color is sent with each item for placeholders.
- Encoding and decoding live in one TypeScript module, covered by tests.

### Camera

- Chase camera behind and above the Dog, looking ahead along the spline, smoothed through turns.
- Taking a Shortcut: the camera follows the Dog into the side lane, with a brief field-of-view widen and speed lines. Under reduced motion, there is no widen and fewer particles.
- When the rival is far behind, a small HUD indicator shows the gap instead of the camera pulling back.

### Riders and Rig assembly

- **One rider base per Dog** (body, head and ears, legs) in a riding pose, with a pedaling loop (legs and cranks) whose speed follows cadence.
- **Bikes** share standard attachment points: saddle, bars, crank center, wheel centers. Every Dog fits every bike.
- **Accessories** attach to named sockets on the Dog: `socket_head`, `socket_neck`. **Trails** attach to `socket_trail` and are Unity particle or ribbon effects tinted with the item's catalog color, not meshes.
- Assembly happens at runtime from the `rig` message. No combinations are baked.
- **Rival:** uses the same system with a rival Dog and bike, rim-lit violet `#AC8AFF` for regular rivals and Furnace orange `#FFA45E` for the Boss.
- **Style:** toon shading with a dark plum outline, cyan rim light, low poly. No photorealism.

### Asset scope for this slice

Modeled in Blender:

- **Track:** Furnace District loop, racing line, Shortcut lane piece.
- **Dogs:** Terrier and Greyhound (the two starter Dogs).
- **Bikes:** Coral BMX, Alley Cruiser, Paper Fixie.
- **Head:** Visor Cap, Neon Goggles. **Neck:** Red Bandana, Bell Collar.
- **Trails:** Cyan Streak, Spark Trail, as Unity effects.

Every other catalog item falls back to a **placeholder**: a generic part for its slot, tinted with the item's catalog `color`, so every Rig renders. Unmodeled Dogs use the Terrier base tinted with the Dog's color. Later items are added one model at a time through a manifest entry.

### Asset pipeline (Blender via GPT 6.3 Astra)

1. GPT 6.3 Astra (delegated through Codex) writes **Blender Python scripts** that build each asset procedurally and run headless (`Blender --background --python build.py`).
2. **The track concept comes first:** a preview render of the Furnace loop and one landmark, reviewed by the user before the full track and riders are built.
3. Scripts are committed at `assets/source/<asset-id>/v1/build.py`, with a preview PNG next to each one for review against the Neon Alley references.
4. Export as **FBX** (Unity's native import, which keeps socket empties and animation clips) to `assets/runtime/<asset-id>/v1/`, then copy or link into the Unity project.
5. Each asset records the design system metadata: ID, revision, role, bounds, socket names, palette roles, and provenance ("Blender script by GPT 6.3 Astra").

### Repository layout

- `unity/BadDogRace/`: the Unity 6.3 LTS project (URP), committed without `Library/`, `Temp/` and builds.
- `unity/builds/ios`, `unity/builds/android`: Unity exports, gitignored and rebuilt from the project. The Expo plugin links them at native build time.
- `src/race/`: track progress function, message protocol, the `RaceView` component (Unity on native, 2D strip on web or on fallback).
- `docs/adr/0003-unity-race-scene-in-expo.md`.

### App integration

- `RideScreen` swaps the 150 px strip for `RaceView`, sized as the main race area in both orientations. All telemetry and controls stay as they are.
- The Unity view is mounted once **at the app root** (`App.tsx`), behind the screens, and kept alive for the app session. It is shown only while a Ride is on screen and is never quit, which works around the iOS restart limit. `RideScreen` drives it through a small shared context, and the HUD draws on top. The integration spike confirms that this layering works on both platforms. *(Builder-check call.)*
- Native runs need dev builds (`expo run:ios`, `expo run:android`). Expo Go no longer runs the race.

### Testing

- **Unit-tested (TypeScript):** the track progress function (lap timing over 45 minutes, rival gap scale, Shortcut states, phase transitions) and protocol encode and decode.
- **Not unit-tested:** Unity rendering and Rig assembly visuals. Each gets a smoke run on a device or simulator: load, `ready`, ride a demo Ride end to end, swap Rig parts, check the fallback by killing Unity.
- **Performance check** on a mid-range phone: steady 60 fps with the full Furnace scene and both riders.

## Build order (for the plan)

0. **User:** install Unity Hub, sign in, and add Unity 6.3 LTS with the iOS and Android modules.
1. **Integration spike (go/no-go gate):** install Unity, embed an empty Unity scene with a cube through the bridge in an Expo 58 dev build on iOS and Android, and pass one message each way. If the bridge doesn't work on Expo 58 / RN 0.88, stop and come back to the user.
2. Track progress function and protocol (TDD), and `RaceView` with the 2D fallback.
3. Furnace District concept render (Astra), then user review. This gates **track** modeling only. Riders follow the approved terrier and BMX references, so step 5 can run alongside steps 3–4. *(Builder-check call.)*
4. Track, racing line and Shortcut lane models. Unity scene, camera, rider placement from frames.
5. Rider base, bikes, accessories and placeholders. Runtime Rig assembly. Trails.
6. ADR 0003, device performance check, polish.

## Left to the builder

- The exact bridge setup for Expo 58 (config plugin options, iOS XCFramework export for the simulator).
- Toon shader and outline technique, lighting, fog, poly and texture budgets, set from the first device test.
- Track length in world units, the rival gap display scale, and the Shortcut lane spawn distance.
- Whether the racing line ships inside the FBX (empties) or as a sidecar JSON.
- Placeholder part shapes.
- Ready timeout length and fallback switch behavior.
