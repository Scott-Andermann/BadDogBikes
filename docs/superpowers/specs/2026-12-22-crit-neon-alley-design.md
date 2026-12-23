# Crit in the Neon Alley style: design

## Intent

Gameplay is good; the graphics are basic and don't hang together. Carry the approved Blue Hour scene
(`assets/source/neon-alley-v1/scene-canal.png`) into one track, Crit, to see how far the style goes.

## Goals

A rider on Crit sees the concept art's neighborhood from the chase camera on a portrait phone.

- **Shops** on both sides wherever there is room: striped awnings, framed warm windows, roof edges, air
  conditioners, vines and plant pots.
- **Neon signs** (fish, cup, paw, ice cream) that stick out over the pavement, so they face the rider.
- **Railing** with lantern posts in place of the crowd barriers.
- **Utility poles and sagging cables** in place of the bulb strings.
- **Reflections** as painted color strips on the ground under signs and windows.
- **Road** with sparse blue grid lines.
- **Sky** with a crescent moon, flat clouds and a hazy layered skyline with ring-topped towers.

## Not in this work

Other tracks, Dogs and bikes, app screens, a canal, textures, gameplay or road shape.

## Constraints

- Shapes and vertex colors only (ADR 0009).
- Speed Trap signs stay clearly visible; nothing blocks the camera.
- Nothing flickers or moves that Reduce Motion doesn't stop.
- The lap looks the same every ride. No words or lettering.
- Must run on a phone. Frame rate is unmeasured until ridden on one.

## Approaches

| Approach | Trade-off |
|---|---|
| **A. Shapes only (chosen)** | Uses the current pipeline, no textures. Flatter than the art. |
| B. A plus a painted skyline image | Closer to the art; adds about 2 MB and a textured shader. Later, if A's skyline is weak. |
| C. AI-made 3D shop models | Style mismatch risk, paid tools, a texture per model. |

## How

- `RaceNightTheme.cs` builds the street. Only Crit uses this theme.
- The route kit gets a `race-night` look for sky and road, so `woods` tracks, which share `blue-hour`
  colors today, don't change. Crit's model is then rebuilt.
- The arch, footbridge, floodlights and grandstands stay, recolored to match.
- Existing tests keep passing. The scenery itself is visual and gets no new tests.

## Done when

The user approves screenshots along the lap, with and without Reduce Motion.

## Left to the builder

Shapes, spacing, how many sign and shop variants, and exact colors within the design system.
