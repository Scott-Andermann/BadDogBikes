# Making the riding scene more exciting

Research for #75, December 2026. It follows the low, wide Sizzle camera first built in #85. Options 1 to 4 are now built on Sizzle (`SizzleScenery.cs`, `EffortSurge.cs`, `RideAir.cs`); see `docs/unity-build.md` for captures. Phone frame rate and comfort are not measured yet.

## Finding

Sizzle has very little near the rider to show movement. Fix that before adding effects.

| What passes the rider on Sizzle | Spacing | At 4 m/s | At 12 m/s |
| --- | --- | --- | --- |
| Trees and buildings, 7–26 m from the road's centre | 19 m or more | every 4.8 s or longer | every 1.6 s |
| Street lamps | 57 m or more | every 14 s | every 4.8 s |
| Dark strips across the road | 80 m | every 20 s | every 6.7 s |
| Centre dashes | none | – | – |

- `add_road` in `assets/source/route-kit/route_world.py` only paints centre dashes on roads at least 6 m wide. Sizzle is 3.2 m wide.
- The road edge is a continuous line, which shows direction but not speed.
- Sizzle uses 25,452 triangles of the builder's 260,000 budget, so there is room for more.
- Unity receives `effort` in every frame but never uses it. Riding harder changes nothing on screen until speed changes.

## Evidence

| Source | Result | What it means here |
| --- | --- | --- |
| [Larish and Flach, 1990](https://corescholar.libraries.wright.edu/psychology/367) | Edge rate (how often features pass) and optical flow rate both raised judged speed. Edge rate explained more. | Put regular detail close to the road. |
| [Holm, Skovhus and Kraus, 2017](https://link.springer.com/chapter/10.1007/978-3-319-55834-9_14) | A wider view raised perceived speed in a third-person racing game. A higher camera also raised it at high speed. | Supports our wider lens. Keep the lower camera to low speeds, as it is now. |
| [Sharan et al., 2013](https://people.csail.mit.edu/lavanya/motionblur.html) | Players noticed motion blur in a racing game, but it didn't improve performance or experience. | Skip blur. |
| [He, 2026](https://repositum.tuwien.at/handle/20.500.12708/230213) (diploma thesis) | Visual wind cues combined with real airflow can affect the experience of virtual cycling. | Weak support for wind streaks on their own. |
| [Zwift drafting](https://support.zwift.com/en_us/drafting-in-zwift-B1ZB6Nxr) | Zwift shows drafting with a bar that grows with the draft. | A draft cue is an established idea. Ours could be in the world. |

The Holm results come from its abstract and search extracts; the full text was not available. No source tested a phone-sized view on a trainer, so our own clips and rides must decide.

## Options, in recommended order

### 1. Detail beside and across the road

- Add low posts, reflectors or grass tufts about every 4 m, just outside the road edge. Add subtle paving joints at the same spacing.
- At 4 m/s something then passes every second. At 12 m/s it is three per second.
- Posts on both sides are about 740 boxes, or 9,000 triangles. Joints are about 740 triangles.
- Keep them short and unlit so they don't hide Speed Traps, or strobe on descents.
- Work: `route_world.py`, then rebuild Sizzle. Other Routes gain it when rebuilt.

### 2. Reward effort immediately

- Use the existing `effort` value: the Dog tucks lower and the Trail grows or brightens above FTP, then settles on recovery.
- This makes slow, hard climbing exciting without faking speed. That matters most on a trainer.
- Work: Unity only (`RaceDirector.cs`, `Rider.cs`, `TrailEffect.cs`). It needs smoothing so noisy power doesn't make it flicker.

### 3. Landmarks and moments

- Give each lap a few places to look forward to: a tunnel or underpass, a tree canopy, a neon arch at the top of the climb, spectators at the finish.
- Overhead objects pass close to the camera and break up the open sky.
- Work: the most art of these options. Clearances around the camera and trap signs need checking.

### 4. Wind, dust and draft cues

- Kick up dust in corners, and add a few wind streaks on descents or while drafting in a Race. `Burst.cs` already makes dust.
- Unity advises [fewer and smaller particles](https://unity.com/how-to/mobile-game-optimization-tips-part-2) to limit overdraw. Use a few opaque meshes like the current Trails.

### 5. Company on the road

- Route Rides are solo. A ghost of the rider's best lap would add a chase, and the scene can already draw other riders.
- This changes gameplay, so it belongs with #72 (Time Trial) or #78 (more riders), not #75.

### 6. Ride sound

- Tire, freewheel and wind sound that follows speed could help, but wait for the Speed Trap audio work in #76. Trap sounds are currently off in iPhone Races with voice cards.

## Not recommended

- **Motion blur:** no benefit in the racing-game study, and it adds a full-screen pass.
- **Camera shake:** Microsoft's [Guideline 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117) says to avoid it or let players turn it off. It would also make the HUD harder to follow during exercise.
- **Moving the world faster than the rider:** #75 requires road progress to match displayed speed.

## Reduce Motion

Apple lists [peripheral motion, multi-speed motion and depth effects](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria) as triggers. Turn off wind, dust and effort surges when it is on. Roadside posts are part of the world, so check them for comfort and hide them if needed.

## Next step

Prototype options 1 and 2 on Sizzle. Capture today's camera, detail at 4 m and detail at 8 m with the commands in `docs/unity-build.md`, at 4 and 12 m/s. Pick one, then check frame rate, trap visibility and comfort on the iPhone.
