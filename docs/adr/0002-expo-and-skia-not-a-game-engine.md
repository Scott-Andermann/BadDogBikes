# Expo + React Native Skia, not a game engine

Superseded for the race scene by [ADR 0003](0003-unity-race-scene-in-expo.md).

We render the game in 2.5D neon (perspective grid, glowing line-art Dogs, particles) using Expo, React Native and Skia, with a native BLE library for FTMS trainer control. A game engine (Unity) was rejected: true 3D isn't needed for the Tron look, and Expo gives better menus/UI, smaller binaries, first-class BLE, and keeps a later desktop build open. Revisit only if the art direction moves to real 3D.
