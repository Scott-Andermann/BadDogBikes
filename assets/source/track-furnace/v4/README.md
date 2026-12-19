# Furnace District v4

Run `/Applications/Blender.app/Contents/MacOS/Blender --background --python build.py` to rebuild everything. Shared road, Shortcut and export code lives in `assets/source/track-kit/kit.py`.

An 8.0 km lap with 16 corners. Every corner has a Shortcut that peels off the inside edge of the road like an exit ramp, climbs over a hazard, and rejoins beyond the corner. Shortcuts start and end on the Dog's own line (1.4 m right of centre), so riding one never hops sideways. The script checks this.

Outputs: `track.fbx` (split into 120 m tiles so Unity can skip what is off screen), `sky.fbx` (the skyline drawn around the camera), `racing-line.json` (Unity) and `layout.json` (the app).
