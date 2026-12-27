# Blue Hour v1

Run `/Applications/Blender.app/Contents/MacOS/Blender --background --python build.py` to rebuild everything. Shared road, Shortcut and export code lives in `assets/source/track-kit/kit.py`.

An 8.0 km road around a harbor, based on the approved `assets/source/neon-alley-v1/scene-canal.png`. Water is always on the left and shops on the right. Shortcuts on headlands are boardwalks over the water; Shortcuts in coves cut behind the shops. Reflections sit only under the lights that cast them, and the far city stays soft, as in the reference.

Unity places Crit's illustrated shopfronts and street props along the town side using `assets/scenery/blue-hour.json` and the shared `neon-shops` atlas. Run `ArtSync.Sync` after rebuilding the track.

Outputs: `track.fbx`, `sky.fbx` (the skyline, moon and stars, drawn around the camera), `racing-line.json` (Unity) and `layout.json` (the app).
