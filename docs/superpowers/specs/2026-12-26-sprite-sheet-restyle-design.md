# Restyle Low Tide and Drive-In Dusk to match the sprite sheets

Status: approved by Scott on 2026-12-26.

## Intent

Dog Bone and Lighthouse Road (Low Tide) and Rattlesnake and Tailspin (Drive-In Dusk) should look like the two sprite sheets: [lighthouse-road.png](../../../assets/source/track-sprites/lighthouse-road.png) and [rattlesnake.png](../../../assets/source/track-sprites/rattlesnake.png). The tracks already use these themes. Only the shapes and colors of their 3D models change.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. The sprites as flat cut-outs beside the road | Exact art, but flat when passed close, and needs textures |
| **B. Restyle the 3D models (picked by Scott)** | Keeps depth and vertex colors like the other tracks, but approximates the art |

## What changes

All in `LowTideTheme.cs` and `DriveInTheme.cs`.

### Low Tide

| Model | Change |
| --- | --- |
| Lighthouse | Rust-orange faceted rock with a green top and grass tufts; a purple-blue roof on the cottage; a warmer lantern under a red dome |
| Pier and Ferris wheel | Purple frame and pier legs, teal spokes, rounded gondolas in red, yellow, teal and green, a star on the hub |
| Beach huts | Level stripes instead of upright ones, on stilts with front steps, white trim, a purple-blue roof, a life ring on some |
| Railings | Chunkier posts with caps and thicker rails |
| Beach grass | Broad, bright green blades growing from small orange rocks |
| Sailboats | Cream sails with a red stripe, a navy band on the hull |
| Gulls | Purple-gray wingtips, a brighter yellow beak |
| Cliff tunnel | Rust-orange rock with a green cap and tufts |

### Drive-In Dusk

| Model | Change |
| --- | --- |
| Rock arch and boulders | Brighter orange facets, green tufts at the feet |
| Saguaros | Brighter green, with rocks and grass at the base |
| Tumbleweeds | Golden orange, woven in rings |
| Movie screen | A blank cream screen lit by three hanging lamps, on A-frame legs; rounder cars in teal and pink |
| Fuel stop | Teal and pink neon canopy, red pumps with hoses, a kiosk with a red roof and yellow windows |
| Neon bone sign | The fuel stop's sign, redrawn on two posts in a rounded cyan frame |
| Trestle | Orange timber with K-shaped braces |

The screen loses its picture of a bone. The bone stays on the fuel stop sign.

## Not changing

- Other environments and their tracks.
- Where landmarks stand, the road, speeds, Speed Traps and the app's screens.
- Skies, ground, sea and mesas. These come from the importer, and the mesas are already the sheet's purple.
- No textures, outlines or new packages. The sheets are reference art and do not ship in the app.

## Constraints

- At most 100,000 triangles of scenery at once.
- Nothing on the road or in the camera's path. Signs and banners stay visible.
- Reduce Motion behaves as it does now. Nothing flashes.

## Security

No new input, downloads, files read at run time, permissions or packages. The change is model-building code with fixed values. The one risk is a ride slowed or crashed by heavier scenery, which the triangle limit and its existing test cover. The sheets are generated art with no words, brands or personal data.

## Checks

- The existing EditMode tests pass, including road clearance, the triangle limit, motion and pop-in.
- No new tests: this changes looks only.
- Before and after screenshots of each changed model, compared with its sprite, shown to Scott before merging.
- Frame rate on an iPhone is not covered unless a device run is made; the PR will say which.

## Left to the builder

Exact colors, proportions and facet counts.
