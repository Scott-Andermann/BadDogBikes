# Furnace District v3

Run `/Applications/Blender.app/Contents/MacOS/Blender --background --python build.py` here to rebuild the overview, metadata, FBX and racing lines. The script checks spacing, shortcut joins, savings and triangle budget, then imports the FBX into an empty scene and checks materials, Col and all three reference empties.

The 12 m road follows the rendered v2 script, including turn 3 at x = 1. Start at (-38, 0, 0) heading east. JSON uses Blender world metres with Z up. Wrap the main line to sample zero and interpolate by lap length divided by point count. Open shortcuts include both ends, so divide their lengths by point count minus one. Entry and exit distances refer to the main lap. Only 3 m separate the first exit and second entry.

Cyan edges mark all three 6.6 m decks. Turn 1 climbs 9 m through sludge, turn 2 climbs 7.6 m over pipes and oil, and turn 5 climbs 4.8 m through rubble and molten slag. Hazards are visual geometry. Unity supplies gameplay and the Base and Emissive shaders using Col.
