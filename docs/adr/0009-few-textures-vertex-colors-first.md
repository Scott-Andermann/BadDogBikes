# Keep textures rare in the 3D scene, color models with vertex colors

We want a small app, so models in the Unity scene get their color from vertex colors and their surface effects from the shared toon shader. A model does not get its own texture. [Our research](../research/mobile-3d-assets.md) found that textures are usually the largest part of a mobile game: one 2048×2048 texture takes 16 MiB uncompressed and about 1.8 MiB even in ASTC 6x6, the compressed format phones read directly. The flat toon look doesn't need them, and today the scene has no texture files at all.

A texture is an exception, for something vertex colors and the shader can't do. It should be shared by several models, use ASTC, and have the smallest Max Size that still looks right on a phone. This covers the 3D scene only; card art, portraits and thumbnails in the Expo app are still images.

This records the decision as of 2026-12-19, before launch. We can revisit it after the app launches if we want to improve the graphics.

The first exception (2026-12-23) is Crit's shop sheet: one 2048×1024 picture, painted shop fronts shared by every shop on the street, ASTC 6x6 on the phone. Built boxes did not have the character of the concept art.

## Considered options

- **Textures with baked normal maps.** This is the usual way to make a simple model look detailed. We rejected it as the default because every model would bring its own maps.
- **Textures downloaded after install.** Large games do this to get past store limits. We are far below those limits, and it would add hosting and a download step before a Ride.

## Consequences

- Detail has to come from geometry, so meshes are what grows. The iOS build of 2026-12-19 holds about 53 MB of scene resources (about 12 MB zipped), and with no textures or audio in the project we take that to be mostly meshes. The triangle budgets in the [rider art guide](../../assets/source/riders/README.md) are therefore our main size control.
- Photorealistic surfaces, printed logos and fine patterns are hard to make this way.
