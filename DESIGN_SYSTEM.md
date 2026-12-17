# badDogBikes · Neon Alley

Use this guide to build a family of illustrations, stickers, patches, apparel and printed pieces from the same artwork. The four images below establish the approved visual direction. The production recipes are starting points for a first proof. No physical sample, ink match or manufacturing file has been approved.

![Blue Hour waterfront with glowing shops and a quiet skyline](assets/source/neon-alley-v1/scene-canal.png)

| Dog portrait | Riding silhouette | Coral BMX |
| --- | --- | --- |
| ![Terrier portrait](assets/source/neon-alley-v1/portrait.png) | ![Terrier riding the BMX](assets/source/neon-alley-v1/ride.png) | ![Coral BMX](assets/source/neon-alley-v1/bike.png) |
| Face, markings and expression | Posture, proportions and movement | Frame, rims and wheel construction |

Use [the reference sheet](assets/source/neon-alley-v1/review.html) to compare the rider at different sizes. The [source notes](assets/source/neon-alley-v1/README.md) preserve the prompts and earlier experiments. **Only scene-canal.png is the approved Blue Hour scene.** The [app design specification](docs/superpowers/specs/2026-12-17-design-system-design.md) covers controls, accessibility and Ride layouts.

## What makes the collection recognizable

Neon Alley is a neighborhood bike club run by mischievous Dogs. Start each piece with one readable gesture. The terrier looks over its shoulder, one ear up and one flopped, with a grin and a bandana trailing behind. Keep that attitude when simplifying the drawing.

- **Dogs.** Give each new Dog a distinct silhouette, expression and one signature detail. Clothing is optional. Keep the terrier’s cream blaze, muzzle, eyebrows and ear shapes consistent across poses. Other Dogs can have entirely different markings.
- **Bikes.** Keep the coral BMX compact, with high bars, chunky tires, five broad spokes and cyan rim stripes. Draw circular wheels on a shared baseline. Use the standalone bike for hidden frame details and the riding pose for scale. Reconcile the saddle, chain and opposed crank arms before reusing the bike under a rider.
- **Drawing.** Use a heavy plum contour, lighter internal lines, large flat color shapes and a few sharp highlights. Reserve the thinnest lines for details that can disappear at small sizes. A silhouette should still read with the highlights removed.
- **Light.** Place the strongest neon near the viewer. Let distant structures fade into cool haze. Align reflections with their sources. In Blue Hour, the shops cast pink and gold streaks near the banks while the middle of the canal stays dark blue. Keep the road quiet beneath the wheels.

## Color and lettering

The approved base colors are digital targets. Use them to brief the printer and compare proofs. Record ink, thread or vinyl matches by supplier and material after sampling.

| Color | Hex | Physical use |
| --- | --- | --- |
| Deep plum | `#180F24` | Keyline, shadow, dark ground and lettering on coral |
| Aubergine | `#291B38` | Secondary shadow and inset shapes |
| Hot coral | `#FF786A` | Signature accent on bandana, frame or focal detail |
| Pale lavender | `#F5F0FA` | Light lettering, highlights and separation on dark materials |
| Soft lilac | `#B9ACC9` | Secondary lettering and midtones |

Keep the warm cream fur and cyan rim light from the reference art. Use the following proposed accent targets for extensions. The Grade names have fixed game meanings. Keep each name with its symbol when making Reward pieces.

| Family | Color direction |
| --- | --- |
| Endurance · Blue Hour | Blue `#72B8FF`, waterfront shops and a long horizon |
| Threshold · Furnace District | Orange `#FFA45E`, tunnels and industrial lighting |
| VO2 Max · Violet Heights | Violet `#AC8AFF`, rooftops and angular towers |
| Reward Grades | Grey `#A5A1B0` · Cyan `#54DDF0` · Magenta `#F477DC` · Gold `#F2CB68` |

Spell the name **badDogBikes**. For a first proof use a bold, plain sans serif with open counters and sentence case for supporting copy. Keep lettering editable in the master. No dedicated wordmark or typeface has been approved. Keep text clear of ears, eyes, spokes and bright reflections.

## Build one master and derive variants

1. **Brief the piece.** Record the subject, reference filenames, intended use, finished dimensions, substrate, viewing distance, process and color limit. Ask the maker for a template and minimum line, gap, bleed and safe-area requirements.
2. **Develop the concept.** Reuse an existing master when possible. For a new Dog or neighborhood, supply the approved images alongside the prompt below. Save the chosen concept and prompt with its source references.
3. **Draw the master.** Rebuild the chosen shapes as editable vectors. Keep contours, fills, highlights, lettering and effects separate. For a rider, separate head, ears, body, limbs, accessory, frame, wheels and crank. Record wheel centers and limb pivots for app reuse. For a scene, separate sky, towers, storefronts, reflections, railing and road.
4. **Make size-specific versions.** Preserve the full illustration for large pieces. For small pieces, merge shadow shapes, open narrow gaps and remove texture first. In one ink, use the substrate as negative space for the blaze, grin and wheel openings. Check both light and dark grounds.
5. **Proof at finished size.** Compare the silhouette, expression, lettering, contrast and color against the references. Check cut or stitch boundaries and inspect a material sample before a production run. Record changes with the proof.

### Reusable art brief

> Create [subject] for badDogBikes in the Neon Alley style. Use [reference filenames] for [specific traits]. Show [pose or view] with [one personality cue]. Use bold plum contours, simplified cel shading and selective rim light. Keep the silhouette clear at [finished size] on [material]. Limit the design to [process and colors]. For scenes, keep distant light subdued and match reflections to nearby sources. Leave lettering separate.

## First physical pieces

| Piece | Starting composition | Proof check |
| --- | --- | --- |
| Die-cut sticker | Use the portrait with a continuous pale outer edge. Bridge fragile tufts and the bandana tips. | Inspect the separate closed cut path around the ear gap and knot. |
| Embroidered patch | Simplify the portrait to plum, cream and coral. Add cyan if thread count permits. | Check a sew-out for open eyes, clear teeth and an unmistakable folded ear. |
| Shirt or tote | Use the full rider on the back or center panel and the portrait as a small companion mark. | Check wheel openings, paw contacts and any white underbase on dark fabric. |
| Bike decal | Use the standalone BMX or a one-ink silhouette. Fit the actual tube template. | Wrap a paper proof around the tube and check what remains visible. |
| Poster or print | Use the waterfront with the rider on the lower lane. Leave sky for optional lettering. | Check the skyline stays quiet and the rider separates from the railing. |

For limited inks, replace glow with a solid bright edge against plum. For full color, use the supplier’s color profile and proof the coral and cyan on the intended stock. Fluorescent inks require a separate material decision. Keep cut paths, spot inks and underbase plates on named layers according to the maker’s template.

## Files and handoff

The source PNGs are visual references. At an example 300 pixels per inch, the 1254 px portrait and rider canvases span about 4.2 inches, the 1536 px bike about 5.1 inches, and the 1672 px city about 5.6 inches before cropping. Use the actual printed image bounds when checking resolution. Build larger pieces from the vector master or suitably detailed scene artwork.

Keep the approved v1 set intact. Give each new asset a stable ID and version, for example `dog-terrier-portrait/v2`. Use these locations as new work is produced.

| Location | Contents |
| --- | --- |
| `assets/source/<id>/<version>/` | Editable master, concepts, prompt and linked source records |
| `assets/catalog/<id>/<version>/` | Brief, reference IDs, dimensions, palette, rights and provenance, proof photos and approval status |
| `assets/print/<id>/<version>/` | Process-specific exports, scale, supplier template and production notes |
| `assets/runtime/<id>/<version>/` | App exports, bounds, layer order and animation anchors where relevant |

Keep an editable source before outlining lettering or expanding strokes. Deliver the maker’s requested format and a labeled preview. Record which exact revision was sampled. A change of material or print process may require a new color match.

Routine additions can follow this reference set directly. Review new visual directions together before replacing the shared references.
