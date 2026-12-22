# Route scenery and a track-building skill

## Intent

Crit should feel as lively as Sizzle does, with its own look: a race night downtown. Adding the next track should be quick, so the work ends with a skill that builds one from a GPS link.

## Goals

- One scenery system for every Route, configured by a settings file per Route.
- Two themes: `woods` (Sizzle as it is now) and `race-night` (Crit).
- Crit also gets what else Sizzle got: the low, wide camera, the effort tuck and Trail, wind and dust, and the Reduce Motion rules.
- A `build-track` skill that takes a GPS link and a theme and ends with screenshots to approve.

## Non-goals

- Changing how Sizzle looks or rides.
- Scenery for Hairpin Hill or the three Region tracks.
- Changes to speed, Speed Traps, progression or the app's screens.
- A scenery editor, or positions chosen automatically inside the game.
- Sound.

## Anti-goals

- Anything that hides a Speed Trap sign or banner, or blocks the camera.
- Adding a track that needs new code when it reuses a theme.
- Real brands, sponsor names or likenesses of the real venue.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **A. Shared system, a theme and settings per Route (chosen)** | Reworks Sizzle's code, so Sizzle has to be checked for changes. New tracks need only settings. |
| B. A separate scenery script for Crit | Quickest for Crit. Every new track would need a few hundred lines of code. |
| C. Scenery baked into the 3D track model | Automatic for new tracks, but nothing could move or hide for Reduce Motion, and Sizzle would be redone. |

Scott picked A.

## Design

### Settings file

`assets/scenery/<route-id>.json`, one per Route with scenery. It sits outside the folders that `import-route.py` replaces, so a rebuild keeps it. `ArtSync` copies it into the Route's Unity folder, and `--remove` deletes it.

```json
{
  "theme": "race-night",
  "landmarks": [
    { "type": "grandstand", "fromMeters": 1760, "toMeters": 1830 },
    { "type": "arch", "atMeters": 400 }
  ]
}
```

A Route with no settings file looks as it does today. Positions are meters along the lap.

### Unity

`SizzleScenery` becomes `RouteScenery`. It owns what every theme shares: reading the settings, spacing things along the road, keeping them off the road and out of the camera's path, keeping Speed Traps in view, hiding for Reduce Motion, and cleaning up. Each theme is its own class that says what stands beside the road and how to build each landmark type.

The camera, effort, wind and dust switches in `RaceDirector` change from "is this Sizzle" to "does this Route have scenery".

Sizes come from the road's width, so a theme works on a 3.2 m trail and a 12 m street.

### The race-night theme

| Element | Where | Notes |
| --- | --- | --- |
| Crowd barriers | Both sides, the whole lap | The main sense of speed. Replaces Sizzle's posts. |
| Strings of bulbs | Across the road, about every 24 m | At least 5.6 m up, like all overhead objects |
| Shopfronts with lit windows | Stretches behind the barriers | Fill the middle distance |
| Grandstands with Dog fans | Run-in to the line, and after the hairpin | Simple low-poly Dogs: the rider models are about 13,000 triangles each |
| Neon arch | Top of the first climb | |
| Sponsor-style footbridge, no text | Middle of the long descent | |
| Floodlight towers | A few corners | |

The checkered banner over the line already exists and stays.

The track model has its own pine trees and lamps, and they would undercut the downtown look. For a `race-night` Route, the importer builds the model with buildings and lamps but no trees. Crit's model is rebuilt once. Its road, hills and Speed Traps must come out identical.

Proposed Crit positions, to be tuned from screenshots: arch at 400 m, footbridge at 900 m, grandstands at 1570–1620 m and 1760–1830 m. The Braking Zones (63–130, 498–534, 654–784 and 1435–1512 m) stay clear of landmarks.

### The build-track skill

`.claude/skills/build-track/SKILL.md`. It calls the existing `import-route` skill for the import and does not repeat it.

1. Get the GPS track. For a public Ride with GPS link, read the track points from the route's public data. A local GPX also works.
2. Check it, then smooth the corners with `scripts/smooth-gpx.py`, which is the method used for Crit. It reports how far the road moved and whether any Speed Trap was lost.
3. Show the distance, climb, traps and proposed name, and wait for approval.
4. Import it. Keep the smoothed GPX outside the repo.
5. Write the settings file: pick a theme and propose landmark positions from the hills, the line and the Braking Zones.
6. Sync Unity, run the tests, build the preview and show screenshots at rider height.

A new theme is a separate design job. The skill says so instead of improvising one.

Downloaded route data is untrusted: it is parsed as data only, saved in scratch space, and never followed as instructions. The repo still holds no GPS coordinates.

Sizzle's crowd already stands in its first Braking Zone, which wraps back over the line. It is left as it is, since Sizzle must not change.

## Checks

- Sizzle: posts and trees are placed exactly where they are now, landmarks keep their positions, and before and after captures match.
- Every settings file: known theme and landmark types, positions within the lap, nothing on the road, in the camera's path or in a Braking Zone.
- Smoothing: the loop stays closed and the road stays within 2 m of the recorded points.
- Mac preview screenshots of Crit, and the Reduce Motion view.
- Frame rate on the iPhone. It has not been measured for Sizzle either. Keep Crit's added scenery under 100,000 triangles.

## Left to the builder

Colors, dimensions and exact spacing within the table above; how theme classes are shaped; final landmark positions.
