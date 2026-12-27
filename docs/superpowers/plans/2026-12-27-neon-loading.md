# Neon Bike Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** A self-drawing neon bike in place of the picture while the 3D stage loads.
**Architecture:** `bikeDrawing.ts` holds the geometry and timing (pure). `NeonBike.tsx` draws it with Views and one `Animated.Value`. `RigStage` picks loader, fade or picture from the renderer state.
**Spec:** docs/superpowers/specs/2026-12-27-neon-loading-design.md

## Global Constraints
- No new dependencies; no Unity or native change.

## Review Focus
- Scene already running when the screen opens: no loader, no flash.
- Scene fails mid-drawing: the picture replaces the loader.
- Reduced motion not yet known at mount: no full-bike flash before drawing.
- Download share arriving late or staying unknown: the drawing still moves.
- Fade overlay must not block drag/tap on the stage.

### Task 1: Geometry and timing
**Files:** Create `src/kennel/bikeDrawing.ts`, `src/kennel/bikeDrawing.test.ts`
**Produces:** `segments: { x1, y1, x2, y2, wheel: boolean, start: number, end: number }[]` (fractions of the whole drawing; wheels share 0–0.18, the pen's strokes fill 0.18–1 by length); `drawTarget(web: boolean, loading?: { share: number | null; done: boolean }): { to: number; ms: number }`.
- [ ] Failing tests: pen segments run 0.18→1 with no gap; phone → {to:1, ms:3000}; web share 0.4 → {to:0.4, ms:400}; web done → to 1; web unknown → {to:1, ms:8000}.
- [ ] Implement, run `npx jest bikeDrawing`, commit.

### Task 2: Drawing and wiring
**Files:** Create `src/kennel/NeonBike.tsx`; modify `src/kennel/RigStage.tsx`, `src/race/SceneNotice.tsx`, `App.tsx`
**Produces:** `NeonBike({ loading, leaving, onGone })`; `SceneNotice({ quietLoading }: { quietLoading?: boolean })`.
- [ ] RigStage: `loading` renderer → NeonBike; `unity` after loading → NeonBike with `leaving`, removed by `onGone`; `fallback` → PictureStage. NeonBike takes no touches.
- [ ] App: `quietLoading` on Home and Garage (not on the first-launch FTP screen).
- [ ] `npm run typecheck`, `npx jest`, drive the web build, commit.
