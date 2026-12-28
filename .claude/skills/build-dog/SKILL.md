---
name: build-dog
description: Design or refine Bad Dog Bikes dogs in the Neon Alley style. Use for editable breed character sheets, Blender rider models, face and riding previews, or integrating a dog into the kennel and Unity race.
---

# Build a Bad Dog Bikes dog

Work from the BadDogBikes repo root. Resolve the breed ID in `src/progression/catalog.ts` and inspect the highest numeric revision of `assets/source/dog-<id>/`, its runtime thumbnail and any existing sheets. Keep the user's requested scope. A preview uses existing geometry. A sheet request ends with editable art. For a targeted revision, preserve features the user already likes and check them against the prior model.

## Establish the character

Inspect the images themselves. Use these project references when present, with newer user direction taking precedence.

- `DESIGN_SYSTEM.md` and `assets/source/neon-alley-v1/{portrait,ride,bike}.png` establish the illustration style and riding proportions.
- `assets/source/dog-terrier-sheet/v2/terrier-character-sheet.png` and `assets/source/dog-terrier-bike-sheet/v2/terrier-bike-sheet.png` establish the sheet layouts and lighting. Read their v1 source notes for the original prompts and v2 notes for the edits.
- `assets/source/dog-terrier/v9/{build.py,preview.png}` is the 3D quality benchmark. Use the breed's own anatomy, coat markings and personality. If the benchmark is missing in this checkout, use the latest available references and identify the gap.

Pick a silhouette, attitude and signature detail. Possible starting points include a cool, long-muzzled Greyhound with a deep chest, a compact alert Corgi with wide ears, or a watchful Border Collie with a sweeping tail. Distinguish similar breeds through proportions and posture. Preserve established designs and treat new traits as proposals.

## Create editable sheets

For a new design, use the image generation workflow with the breed art as the identity reference and the Terrier sheets for layout. Review the standing design before deriving the riding pose. Honor any requested user review point. Reuse accepted sheets when moving into 3D.

- **Standing** — White 2×2 sheet. Front and right-facing profile above, rear and front three-quarter below. Relaxed bipedal A-pose with open paws and exposed neck. Leave detachable gear off.
- **Mounted** — Front, right-facing side, rear on the Coral BMX. Align tire baselines and rider scale, with clear white gutters. Show the same seated pose, grip and pedal contacts. Add removable gear only as appropriate.
- Use broad plum contours, clean cel shading, natural coat colors and restrained highlights. Omit electric-blue rim accents. Check anatomical left/right markings across rotations, tail position, full silhouettes and consistency of skull, shoulder and hip heights. Resolve impossible bike details against the actual bike and rig.
- Save versioned PNG previews, editable OpenRaster masters and source notes with prompts and references in `assets/source/dog-<id>-sheet/vN/` and `assets/source/dog-<id>-bike-sheet/vN/`. Give each view a named raster layer plus a transparent review layer. Inspect gutters before splitting. Verify that recompositing the layers reproduces the PNG. Keep earlier revisions available.

## Sculpt for the riding camera

Read `assets/source/riders/README.md` and the breed's current builder. Start a new numeric revision from that builder, using the shared kit in `assets/source/riders/`. Adapt the Terrier v9 techniques selectively. Its eye and muzzle coordinates depend on its skull.

- Shape the torso with continuous sections from pelvis through waist, ribcage and neck. Recess thigh roots inside the pelvis and taper toward the knee. Sweep each arm through the elbow to the palm. Inspect shoulder and hip joins from behind and mid-stroke for disconnected rounded shapes.
- Carry forehead, cheeks, nose bridge and muzzle on one shaped surface. Use markings and a few silhouette-defining fur groups. For a shaggy tail, start slim and distribute tufts from root to tip. Smooth-coated breeds need their own treatment.
- Translate attitude into brow angle, lid shape and gaze. Default to a relaxed closed mouth with a working jaw. The illustrated Terrier's toothy smirk looked awkward in 3D. Shape tapered eye corners and a rounded lower lid on a shallow lens. Seat iris, pupil and catchlights on that lens, clip to the lids and return the rim into the skull. Projecting eyes down the snout distorted the far eye in isometric views.
- Maintain the kit's skull and neck fit envelope, seat, grips, pedal targets, named joints, parenting and sockets. Retain the 25-frame pedal loop. Keep gear separate. Use vertex colors, a neutral or warm preview rim, and at most 14,000 triangles per dog. Check actual metadata after export.

## Fit a small breed to the standard bike

Use `assets/source/dog-terrier/v11/build.py` as the worked example and `assets/source/dog-terrier/v11/preview.png` as the approved size reference. The Terrier used v9 as its full-size base. We tried `SIZE = .89` in v10 and settled on `.80` in v11. Both revisions start from v9. Apply the factor once to the new breed’s own full-size model. Tune it by silhouette, using .80 as a starting point.

1. Build the dog at the standard contact points. Capture `before = k.objects()` and transform only `k.objects() - before`. Strip Blender’s numeric suffixes when matching paired meshes.
2. Scale the torso, head and tail about `kit.SEAT` using `pivot + SIZE * (location - pivot)`. Use local zero for parented parts such as ears and jaw. Scale mesh data once and retain the joint pivots. Scale the head and neck socket positions and their local scale so hats and collars follow the smaller dog. Keep the bike, seat anchor, paw markers and feet at their authored size and positions.
3. Move each shoulder with the torso. Blend arm vertices from the scaled shoulder to the original world-space grip using smoothstep. In v11, `fit_arm` uses the original model-space Y range .07–.33 m. Adapt the blend to the breed’s elbow and wrist. Check that the fingers wrap the grips.
4. Thin haunches and shins in local X and Y. Preserve local Z length and the crank animation. Tuck each upper thigh into the narrower pelvis by subtracting `hip_x * (1 - SIZE) * blend` from local X. Fade `blend` from 1 at the root to 0 before the knee, over .28 m on the Terrier.
5. Compare the new dog with the Terrier, Husky and Saint Bernard at the same camera scale, bike and pedal phase. Check hip joins from behind and verify both feet against `smooth.pedal(side, frame) + Vector((0, 0, .064))` for frames 1–25. Confirm that Unity’s `Rider.Attach` fits gear using the socket-to-seat scale ratio.

Use the shared `kit.py fit` view below for size and gear comparisons. The individual preview helper auto-frames each dog and places its optional bandana at the standard neck position.

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" -b --factory-startup --python-exit-code 1 \
  -P assets/source/riders/kit.py -- fit /tmp/small-breed-fit.png \
  dog-corgi,bike-coral-bmx,neck-red-bandana dog-terrier,bike-coral-bmx,neck-red-bandana \
  dog-husky,bike-coral-bmx,neck-red-bandana dog-saint-bernard,bike-coral-bmx,neck-red-bandana
```

Replace `dog-corgi` with the breed under review.

## Render and verify

Run the bundled [preview helper](scripts/preview.py) with Blender from the repo root. Set `PREVIEW` to the helper beside this skill if using an installed copy. It renders the latest numeric source revision into a scratch directory. Use a fresh directory per comparison. The optional `--view` selects front, side, rear, three-quarter, opposite or isometric. Use `--frame` for pedal phases and `--bandana` for the mounted Red Bandana.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
DOG=dog-greyhound
PREVIEW=.claude/skills/build-dog/scripts/preview.py
OUT=$(mktemp -d)
"$B" -b --factory-startup --python-exit-code 1 -P "$PREVIEW" -- "$DOG" "$OUT" --mode face
"$B" -b --factory-startup --python-exit-code 1 -P "$PREVIEW" -- "$DOG" "$OUT" --mode mounted
"$B" -b --factory-startup --python-exit-code 1 -P assets/source/riders/kit.py -- pose "$OUT/poses.png" "$DOG"
"$B" -b --factory-startup --python-exit-code 1 -P assets/source/riders/kit.py -- fit "$OUT/gear.png" "$DOG,bike-coral-bmx,head-visor-cap,neck-red-bandana" "$DOG,bike-paper-fixie,head-neon-goggles,neck-bell-collar"
```

Inspect the renders. Check both three-quarter angles, the elevated isometric view and thumbnail size for pupil drift, floating layers and brow clearance. Check the rear gameplay silhouette, paws on grips, saddle contact, knees at frames 1, 7, 13 and 19, and extreme jaw, ear, tail and arm poses. Show the views that answer the user's request, including full wheels and ears for a mounted preview.

## Deliver a model update

Run Blender with `-b --factory-startup --python-exit-code 1 -P assets/source/dog-<id>/vN/build.py` for the new revision. Verify the FBX, thumbnail, metadata and intended mesh changes. Reimport the FBX to check vertex colors, rig hierarchy and animated legs. Compare all 25 foot positions against `smooth.pedal` with the kit's foot offset when changing legs.

Update the breed's thumbnail in `src/design/itemArt.ts`. Copy the runtime FBX into `unity/BadDogRace/Assets/Resources/Riders/dog-<id>.fbx`, preserving its Unity GUID. Check `Assets/Editor/ArtSync.cs` for the current revision selection. Verify the import using the editor version in `unity/BadDogRace/ProjectSettings/ProjectVersion.txt`. Inspect the Unity log and working tree for incidental changes. Save the chosen preview with the new source revision and distinguish Blender previews, Unity import and any in-game checks actually performed.
