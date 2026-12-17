# badDogBikes design system: Neon Alley

Status: agreed visual direction recorded; builder defaults below are proposals for implementation. No artwork or UI has been built or visually approved yet.

## Intent and scope

Give the Expo / React Native / Skia app a consistent visual language and a repeatable asset workflow. Neon Alley is a mischievous underground bike club run by Dogs, set in futuristic city neighborhoods. Quiet controls support expressive character art. Training remains legible during effort.

This document supplements [the PRD](../../PRD.md), [the glossary](../../../GLOSSARY.md), and the [Skia architecture decision](../../adr/0002-expo-and-skia-not-a-game-engine.md). It does not change training, progression, or Reward rules. Scope includes tokens, shared components, Ride composition, and asset production conventions. Implementation, finished art, and a complete character roster are subsequent work.

Avoid cluttered arcade menus, fine-detail interactions during Challenges, unreadable glowing numbers, generic interchangeable Dogs, and flattened artwork that cannot adapt to orientation.

## Approaches considered and chosen

- Midnight Circuit: angular neon outlines and sparse tracks; focused and competitive, with less character-led expression.
- **Neon Alley, chosen:** dark plum, coral controls, expressive Dogs, and futuristic neighborhood streets. Supports a distinctive cast and varied Regions.
- Vector Arcade: chunky geometric characters and a small shape kit; economical to produce but more abstract and nostalgic.

For production, the user chose AI-assisted concepts standardized into layered vectors. Entirely code-drawn art would be easier to parameterize but less illustrated; commissioned illustration offers detailed art direction with greater production cost. Code-drawn icons, grids, and effects complement the chosen character workflow.

## Agreed visual decisions

### Base palette

| Semantic role | Name | Value |
| --- | --- | --- |
| Background | Deep plum | `#180F24` |
| Panel | Aubergine | `#291B38` |
| Primary action | Hot coral | `#FF786A` |
| Main text | Pale lavender | `#F5F0FA` |
| Secondary text | Soft lilac | `#B9ACC9` |

Use dark text on coral buttons. Keep training numbers crisp and free of glow. Concentrate neon effects in the race, Region art, and rewards. Menus use restrained surfaces and clear type; do not decorate every container with borders or neon.

### Regions

| Level Type | Region art direction | Atmosphere |
| --- | --- | --- |
| Endurance | Blue Hour | Cool blue streets, long horizons, relaxed neighborhoods |
| Threshold | Furnace District | Orange-lit industrial blocks, tunnels, rhythmic machinery |
| VO2 Max | Violet Heights | Electric violet rooftops, skyline silhouettes, sharper lighting |

Region names here are visual direction names, not additional gameplay vocabulary. Region accents affect scenery and artwork; controls and training indicators retain their meaning everywhere. Ramp Test uses the shared city language and a distinguishable Pacer; its specific scenery is left to the builder.

### Dogs and bikes

Dogs ride bikes. Use exaggerated ears, expressive posture, and simple recognizable silhouettes. Cycling gear is not required. Breed, expression, accessories, clothing, and distinctive bikes can establish personality. Choose a few readable traits rather than many tiny details. Keep the retro neon line-art foundation with simplified shapes and selective fills to support expressions.

Dogs must remain identifiable without their accent color. Distinguish the rider, Rival, Boss, and Pacer through silhouette, placement, and labels as appropriate, not color alone.

### Orientation

Support portrait and landscape during Rides. Reframe separate scene layers rather than stretching or cropping a flattened race image. Keep telemetry and essential controls inside safe areas in either orientation. Preserve Ride state and timers through rotation. Other screens may begin portrait-first; additional adaptation is a builder decision.

## Proposed implementation defaults

These details were not individually selected by the user. They make the direction buildable and may be refined during the first visual review.

### Tokens and type

Maintain one typed token source shared by React Native controls and Skia scenes. Separate primitive values from semantic roles such as `surface.panel`, `action.primary`, `reward.cyan`, and `region.endurance`. Components consume roles rather than inline hex values. Region art never overrides action, telemetry, or status tokens.

Start with the native system sans-serif for readable UI and tabular numerals for telemetry. Use weight and size for hierarchy; keep personality in artwork until a display font earns its place in the reference review. Initial size roles in logical units: supporting 14, body 17, section 24, title 32, primary telemetry 48–64 depending on available space. Respect text scaling and allow reflow instead of clipping.

Use spacing steps of 4, 8, 12, 16, 24, and 32; control radii of 12 and panel radii of 16. Start touch targets at 48 logical units, with Recovery options at least 64 high and expanded as available. These are starting values, not a reason to shrink readable content to fit.

### Semantic colors

Candidate art and Reward accents, pending visual validation:

| Role | Candidate |
| --- | --- |
| Reward Grey | `#A5A1B0` |
| Reward Cyan | `#54DDF0` |
| Reward Magenta | `#F477DC` |
| Reward Gold | `#F2CB68` |
| Endurance scenery | `#72B8FF` |
| Threshold scenery | `#FFA45E` |
| VO2 Max scenery | `#AC8AFF` |

Reward badges always include the Grade name and a distinct symbol. Training state uses explicit labels and position on a target indicator; do not reuse Reward grading to imply workout quality. Status colors get separate semantic tokens even when a primitive is shared. Connectivity problems, warnings, and errors require an icon and explanatory text, not merely a hue change. Exact status shades and interaction-state shades are builder decisions to validate with the first components.

Check final combinations for at least 4.5:1 contrast for normal text and 3:1 for large text and meaningful UI graphics. Validate over actual backgrounds; glow does not count toward contrast. No contrast or device validation has been completed yet.

### Components and Ride composition

Build a small shared set: buttons, selectable options, panels, telemetry readouts, status banners, Grade badges, Dog portraits, Region selectors, and Recovery choices. Specify pressed, selected, disabled, loading, and focus states where applicable. Selected options need a shape or checkmark cue alongside color.

Portrait composition: telemetry above a reframed race scene, with remaining phase information grouped consistently. Landscape composition: compact telemetry along an edge with a wide race viewport. In both cases, elapsed time, phase time remaining, target watts, actual watts, and cadence remain visible; HR is optional when paired. Keep the rider and Rival visible together where possible.

During Challenges, the large race interaction area triggers Surge. Explicit pause controls take precedence over that hit area; tapping pause must never trigger Surge. Show charges and availability without asking for decisions. Preserve manual pause and quit behavior from the PRD.

Recovery presents at most three large options, with countdown and a visibly identified default choice. Selection closes 30 seconds before the next Challenge per the PRD. Recovery art must not obscure telemetry. Warm-up provides the Map preview.

Use motion to convey pedaling, effort, Surge, and results. Avoid continuous flashing and decorative movement behind numbers. Reduced motion keeps essential race feedback while removing camera shake and reducing particles, parallax, and pulsing glow. Native controls provide accessible labels; meaningful Skia state must also be exposed through an accessible UI layer.

## Asset production workflow

### Establish references first

Review one Dog, one bike, and one Region scene together before treating any art as the style reference. Include the Dog at race size, its portrait, and scene compositions for both orientations. Confirm silhouette, expression, stroke weight, glow, and layering. Palette approval does not constitute approval of unseen artwork.

The agreed working interpretation is to create routine assets autonomously once those reference assets are approved, asking again when introducing a materially new visual direction. Preserve this distinction in future work.

### Create each asset

1. Check the asset inventory and reuse existing art or components where appropriate.
2. Write a brief identifying role, personality, target display size, orientation needs, animation needs, and the approved references it follows.
3. Generate concept images using the references and a stored prompt. AI output is concept material; it is not automatically a production-ready vector or animation rig.
4. Rebuild the selected concept as simplified layered vectors. Use consistent proportions and palette roles. Do not rely on automatic tracing to produce clean animation geometry.
5. Separate moving parts and effects. For a Dog and bike, include body, head/ears, limbs, accessories, frame, wheels, and effect anchors as needed. Record pivots, wheel centers, bounds, and layer order. Scenery separates sky, distant skyline, buildings, track, and foreground accents.
6. Export and inspect the asset in its actual context, at its smallest intended size, against each relevant background and in both Ride orientations.
7. Save source, exports, prompt, reference identifiers, and metadata together. Update the inventory so subsequent work can reuse it.

### Files and asset contract

Proposed structure: `assets/source/<asset-id>/` for editable vectors and concept material; `assets/runtime/<asset-id>/` for app exports; `assets/catalog/` for metadata and reference sheets. Use stable descriptive IDs such as `dog-<name>-ride` and explicit revisions in metadata.

Use SVG as editable vector interchange and simple Skia-compatible path data or validated SVG subsets at runtime. Implement glow and particles in Skia rather than relying on unsupported SVG filters. Raster textures are optional exceptions with explicit resolution and memory budgets. Export transparent raster material when a cutout is required; keep UI text outside images.

Metadata records: ID, revision, role, source path, runtime paths, logical bounds/viewBox, palette roles, layer order, animation anchors, supported poses, reference versions, prompt/tool provenance, and source usage rights. Never invent provenance for imported references. Keep production assets usable locally without image-generation services at runtime.

Reusable concept prompt structure:

> badDogBikes Neon Alley. Create [asset role] with [personality and silhouette]. Follow [approved reference IDs]. Retro neon 2.5D, expressive simplified shapes, selective glowing line work, dark plum city atmosphere, [Region palette if relevant]. Readable at [target size]. Show [required view/pose]. Keep [moving parts] separable. No embedded UI text. No required cycling gear. Avoid tiny decorative detail and photorealism.

The prompt supports consistency; the reference sheet and production review are authoritative. Set exact stroke ratios, character proportions, rig conventions, export sizes, and scene performance budgets from the first approved assets and device prototype rather than pretending they have been validated already.

## Completion criteria for subsequent implementation

- Tokens feed both native UI and Skia without competing color definitions.
- Representative components demonstrate interaction states, readable text, and non-color cues.
- A Ride composition works in both orientations without losing required telemetry.
- The initial Dog, bike, and scene receive visual review and become versioned references.
- A second asset can be produced from the saved brief, prompt, source conventions, and references without inventing a new style.
- On-device checks cover text scaling, contrast, touch interaction, reduced motion, and representative animation performance before the system is called production-ready.

No product code, generated assets, test changes, or dependency installation are included in this documentation step.
