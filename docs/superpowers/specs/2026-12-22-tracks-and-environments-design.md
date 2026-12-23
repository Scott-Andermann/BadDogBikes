# Six new tracks and three environments

Status: approved by Scott on 2026-12-22. Security review passed the same day, with the conditions below. Step 1 is planned in [Barricade](../plans/2026-12-22-barricade.md).

## Intent

Riders have two themed Routes, and every Route sits under the same blue night sky. Six new tracks and three new environments keep things fresh: each ride should look and feel different from the last.

## Goals

- Six made-up tracks: Barricade, Tailspin, Rattlesnake, Dog Bone, Lighthouse Road and Caldera.
- Three environments: Drive-In Dusk, Low Tide and Hothouse. Each has its own sky, light, ground, roadside and landmarks.
- After this, a track in any existing environment needs only a GPX and a settings file.
- A 20 km Route runs as smoothly as a short one.

## Non-goals

- Snow Globe, which Scott saved for a later batch. Shoelace, Good Boy, Crooked Tail and Slip Lead are dropped.
- Changes to speed, Speed Traps, Spills, progression or the app's screens.
- Changes to how Sizzle, Crit, Hairpin Hill or the three Region tracks look.
- Sound, weather that affects riding, or a time of day that changes during a Ride.

## Anti-goals

- Anything that hides a Speed Trap sign or banner, or blocks the camera.
- Brands, readable words on signs, or likenesses of real places. Signs show pictures, such as a neon bone.
- A bright scene that makes the ride numbers harder to read.

## The tracks

![Maps and elevation profiles](2026-12-22-tracks-and-environments/tracks.png)

Figures come from `import-route.py --check`.

| Track | Environment | Length | Climb | Steepest | Speed Traps | Width |
| --- | --- | --- | --- | --- | --- | --- |
| Barricade | Woods (exists) | 4.51 km loop | 104 m | 14% | 0 | 4.5 m |
| Tailspin | Drive-In Dusk | 3.77 km loop | 59 m | 8% | 4 | 12 m |
| Rattlesnake | Drive-In Dusk | 9.16 km one way | 219 m | 8% | 5 | 10 m |
| Dog Bone | Low Tide | 3.24 km loop | 14 m | 3% | 7 | 10 m |
| Lighthouse Road | Low Tide | 19.99 km one way | 400 m | 13% | 0 | 10 m |
| Caldera | Hothouse | 6.53 km one way | 298 m | 14% | 4 | 9 m |

- **Grades** stay within what a trainer can hold: at most 15%, on short hills of about 150 m, and 8% on steady climbs. No stretch over 8% is longer than 150 m, and no 300 m of road averages more than 8% uphill. `test_concept_routes.py` checks all six tracks. Barricade, Lighthouse Road and Caldera were redrawn for this after the first version. Hairpin Hill's first climb was eased to the same limits; its hairpins and descents are unchanged. Tailspin's crest was moved about 230 m earlier so that riders reach its Speed Traps on a descent. Dog Bone's knobs are 20 m fuller and its straights rise a little, because on the first version braking for its Speed Traps lost more time than it saved.
- **Rattlesnake** drops 221 m, then climbs back to finish 2 m below its start. All its Speed Traps are on the descent.
- **Caldera** is an uneven spiral that ends down inside the crater.
- **Barricade** is narrower than first drawn (6 m), because the woods landmarks look best under 5 m. Sizzle already fits a Race on 3.2 m.

[`make_concept_routes.py`](../../../assets/source/route-kit/make_concept_routes.py) draws all six as GPX files, so any track can be rebuilt. The shapes are invented, so they reveal no home or real ride.

## The environments

![Concept sketches](2026-12-22-tracks-and-environments/environments.png)

These sketches set the mood and palette. The game version keeps its low-poly toon look, with vertex colors and no textures ([ADR 0009](../../adr/0009-few-textures-vertex-colors-first.md)).

| | Drive-In Dusk | Low Tide | Hothouse |
| --- | --- | --- | --- |
| Setting name | `drive-in` | `low-tide` | `hothouse` |
| Sky | Violet to orange, with a large low sun | Pale blue to peach, with a small low sun and clouds | Near-black green, stars and a red glow |
| Ground | Rust and clay | Grass and sand, with sea on one side | Deep green, darker toward the volcano |
| Beside the road | Saguaros, rocks, low reflector posts | White railings on the sea side, beach huts and grass on the other | Ferns and glowing mushrooms |
| Farther out | Mesas | Boats, headlands | Volcano with lava streams |
| Moving | Tumbleweeds, blowing dust | Gulls, bobbing boats | Fireflies, embers |

### Landmarks

| Environment | Name | Placed by | What it is |
| --- | --- | --- | --- |
| `drive-in` | `rock-arch` | at | Natural arch over the road |
| | `movie-screen` | from–to | Drive-in screen beside the road, with a few parked cars |
| | `fuel-stop` | from–to | Neon-edged fuel stop beside the road |
| | `trestle` | at | Rail bridge overhead |
| `low-tide` | `lighthouse` | at | Tower whose beam turns once every 6 seconds |
| | `pier-wheel` | at | Pier with a slow Ferris wheel, on the sea side |
| | `cliff-tunnel` | from–to | Rock tunnel with openings toward the sea |
| | `crowd` | from–to | The existing simple Dog fans |
| `hothouse` | `lava-falls` | at | Lava pouring down a rock face beside the road |
| | `rope-bridge` | at | Rope bridge overhead |
| | `vine-tunnel` | from–to | Vines and leaves that meet over the road |
| | `dog-gate` | at | Gate with two stone Dogs |

### Starting positions

In meters. All are inside the lap and clear of Braking Zones. Screenshots decide the final spots.

| Track | Landmarks |
| --- | --- |
| Barricade | tunnel 800–835, canopy 1380–1450, arch 2130, arch 3520, crowd 4490–4508 |
| Tailspin | movie-screen 900–940, trestle 1500, rock-arch 1850, fuel-stop 3080–3110 |
| Rattlesnake | rock-arch 620, trestle 2300, movie-screen 5150–5190, fuel-stop 6400–6430, rock-arch 7700, trestle 8900 |
| Dog Bone | pier-wheel 150, crowd 1440–1480, lighthouse 1610, crowd 3170–3210 |
| Lighthouse Road | cliff-tunnel 2600–2660, pier-wheel 3400, cliff-tunnel 7800–7860, pier-wheel 10800, cliff-tunnel 14200–14260, pier-wheel 15900, crowd 19900–19940, lighthouse 19960 |
| Caldera | dog-gate 160, vine-tunnel 900–960, rope-bridge 2000, lava-falls 3050, vine-tunnel 3700–3760, rope-bridge 4700, lava-falls 5400, dog-gate 5900 |

## Approaches

| Approach | Trade-off |
| --- | --- |
| **A. Each environment is a reusable look (recommended)** | The importer and Unity both learn the new looks. Later tracks need only settings. |
| B. Recolor the finished models inside Unity | Less importer work, but the ground, trees and buildings keep their Blue Hour shapes. A desert would still have pine trees, and there would be no sea. |
| C. Model each track by hand, like the three Region tracks | The most control per track, but six large art jobs, and nothing to reuse. |

A extends the scenery system Scott picked for Crit. Approving this document picks A.

## Design

### One setting picks the whole look

`theme` in `assets/scenery/<route-id>.json` already picks the roadside. It now also picks the sky, light and ground. `woods` and `race-night` keep Blue Hour's, and so does a Route with no settings file.

- **Importer.** The colors and sky fixed in `route_world.py` move into one table of looks. It also says what stands farther out: pines, buildings, mesas and so on. This replaces `IN_TOWN`. The importer writes the look's name into `racing-line.json`, where Unity already reads it.
- **Unity.** `RaceTheme.For` gains the fog, light and bloom for the three looks. `SceneryTheme.Named` gains their three classes.
- **Unknown names.** The importer stops with a clear message. Today `RaceTheme` quietly falls back to Furnace.

The importer reads the settings file, so it has to be written before the import. The `build-track` skill already does this for `race-night`; it now does it for every theme.

### Roads stay dark

Every look keeps dark asphalt, including the bright ones. The amber braking arrows, edge lines and paving joints then stay readable without per-environment versions. Arrows need at least 3:1 contrast with the asphalt. Speed Trap signs and banners keep their dark faces, and the banners gain a dark frame if one gets lost against a bright sky.

### Sea

Low Tide settings carry one more field, `"sea": "left"` or `"right"`. On that side the ground falls away to a flat sea that runs out into the haze. Lighthouse Road has the sea on its right. Dog Bone is a small island with the sea all around the outside of its loop, on its left. The strip between its two straights stays land.

### Long Routes

Today the whole roadside is built when a Route loads. Crit's 1.8 km may use up to 100,000 triangles, so 20 km at the same density would need over a million, and placing trees would stall the load.

Instead, Unity builds the roadside in 60 m stretches near the rider and removes them once they are far away. Near means within 400 m in a straight line, which is as far as the camera draws. Distance along the road would not do, because a road that doubles back brings far-off stretches into view. No more than 100,000 triangles of scenery exist at once. Random choices depend on the position along the road, so a stretch looks the same every lap.

This applies to Routes over 4 km. Shorter ones, including Sizzle, Crit and Summit Speedway, fit the limit and keep building everything at once, so the existing ones cannot change.

### Motion

Reduce Motion hides the roadside, tumbleweeds, dust, gulls, fireflies and embers, as it already does for posts and barriers. The lighthouse beam, Ferris wheel and boats stop where they are. Tumbleweeds never cross the road. Nothing flashes, and lights passing overhead stay under three a second.

### Caldera's ground

The ground takes its height from the nearest piece of road. Between laps of the spiral, that could leave tall steps. If the first screenshots show them, blend the height between neighboring laps. The road must not move. Up to 4.9 km of Caldera's road is within view at once, so its roadside has to be sparser than Sizzle's to stay under the triangle limit.

## Build order

Each step is its own pull request and can ship alone.

1. **Barricade.** Uses existing scenery. Also moves the track-drawing script into the route kit and adds building the roadside as you ride, which Barricade's 4.5 km already needs.
2. **Drive-In Dusk, with Tailspin and Rattlesnake.** Includes switchable looks.
3. **Low Tide, with Dog Bone and Lighthouse Road.** Includes the sea.
4. **Hothouse, with Caldera.**

Each step also updates the `build-track` skill, `docs/unity-build.md` and the Scenery entry in `GLOSSARY.md` where they list themes.

## Security

- Everything ships inside the app. There are no new downloads, accounts, permissions or packages.
- The tracks are invented, and the repo still holds no GPS recordings.
- Settings files are part of the repo. Theme, landmark and `sea` values must match known names, and positions must be inside the lap.

### Security review, 2026-12-22

Covered: the importer, settings files, messages from the app to Unity, the new script and images, privacy, and rider safety. Nothing blocks the work.

| Finding | Risk | What the build must do |
| --- | --- | --- |
| Scenery built and removed during a ride can leave its meshes in memory | Medium: on a long ride the app could run out of memory and close mid-workout | Free each stretch's meshes when it goes, with a test (step 1) |
| The rider's position comes in a message from the app, and it now decides what gets built | Low: a broken or huge value could freeze the scene | Ignore values that aren't finite, wrap or clamp the rest, and never do more work than one view's worth (step 1) |
| The importer treats an unreadable settings file as if there were none | Low: a typo ships the wrong look | Stop with a clear message (step 2, already in this design) |
| Lights and signs passing at speed | Low: flashing can trigger seizures | Keep the limit of three a second. Lights 6 m apart need a stretch where even a strong rider (450 W, 100 kg) stays under 64 km/h, so not a fast descent. Barricade's tunnel and canopy were moved for this (every step) |

Checked and fine: route names cannot point outside their folders, Blender starts without a shell, no new packages or network calls are needed, and the new script and images hold no location, name or personal data.

## Checks

- **Existing Routes:** Sizzle, Crit and Hairpin Hill come out of the importer identical, and before and after captures match.
- **Every settings file:** the existing test covers known names, positions and Braking Zones. It grows to cover `sea`.
- **Clear road:** no scenery on the road or in the camera's path, for each new environment.
- **Long Routes:** the triangle limit holds along all of Lighthouse Road, no gap appears ahead of the rider, and a stretch looks the same on every lap.
- **Contrast:** arrows against asphalt in each look. Ride numbers over Low Tide's sky, checked in the app's web build.
- **Screenshots:** every landmark from about 30 m away, every Speed Trap sign, and one Reduce Motion view per environment, shown to Scott before merging.
- **On an iPhone:** frame rate and load time on Rattlesnake, Lighthouse Road and Caldera. The app has not been measured with scenery yet, so take Crit as the baseline.
- **App size:** the six tracks add about 17 MB of uncompressed source files. Lighthouse Road is 6.5 MB of that. Measure the built app before and after each step.

## Left to the builder

Exact colors, shapes and spacing within the tables above; how looks are stored; how far ahead stretches are built; final landmark positions.
