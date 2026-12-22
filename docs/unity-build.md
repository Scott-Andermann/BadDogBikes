# Building the Unity race scene

The race scene is a Unity 6 project in `unity/BadDogRace`. Everything is driven by batch-mode entry points in `Assets/Editor/RaceBuild.cs`; there is no hand-edited scene.

```sh
U="/Applications/Unity/Hub/Editor/6000.7.1f1/Unity.app/Contents/MacOS/Unity"
cd unity/BadDogRace
```

| Goal | Command | Output |
| --- | --- | --- |
| Copy art from `assets/runtime` into the project | `"$U" -batchmode -quit -projectPath . -executeMethod ArtSync.Sync` | `Assets/Resources/{Riders,Tracks,Kennel}` |
| Web demo (Expo web) | `"$U" -batchmode -quit -projectPath . -executeMethod RaceBuild.BuildWebGL` | `public/unity/` (git-ignored) |
| Mac preview player | `"$U" -batchmode -quit -projectPath . -executeMethod RaceBuild.BuildMac` | `unity/builds/mac/` |
| Screenshots of the attract loop | `unity/builds/mac/BadDogRace.app/Contents/MacOS/BadDogRace -batchmode -raceShots <dir>` | `<dir>/shot-0..6.png`; add `-raceTrack blue-hour` or `-raceTrack violet-heights` for the other tracks, and `-raceInLine` for a Race's line of riders |
| 10 seconds of riding, 30 frames a second | the same with `-raceClip <meters>` to say where it starts | `<dir>/clip-000..299.png` |
| Pictures of the menu stage | `<the same Mac player> -batchmode -stageShots <dir> <file>` | One PNG per line of the file; each line is `<seconds>\|<stage message JSON>` |
| Unity tests | `"$U" -batchmode -projectPath . -runTests -testPlatform EditMode -testResults <file>` | NUnit XML |
| Android export | `-executeMethod RaceBuild.ExportAndroid` | `unity/builds/android` (linked by the bridge's Expo plugin) |
| iOS export | `-executeMethod RaceBuild.ExportIOS` | `unity/builds/ios-export` |

`ArtSync` takes every `dog-`, `bike-`, `head-` and `neck-` model in `assets/runtime` at its newest revision, and pins the tracks (`Tracks`). How to model a part: `assets/source/riders/README.md`. A new item also needs a line in `src/design/itemArt.ts`; `src/kennel/rigArt.test.ts` fails when a catalog item has no model or picture. The track's `build.py` also writes `layout.json`, which `src/race/layouts.ts` imports; `src/race/layouts.test.ts` fails if the app and Unity use different revisions.

## Compare the Sizzle chase camera

Build the Mac preview player, then capture the same stretch at a fixed 4 m/s (14.4 km/h).
Run these commands from the repo root.

```sh
PLAYER=unity/builds/mac/BadDogRace.app/Contents/MacOS/BadDogRace
for view in baseline low wide; do
  "$PLAYER" -batchmode -raceTrack route-sizzle -raceClip 35 -raceSpeed 4 \
    -raceCamera "$view" -raceShots "/tmp/sizzle-$view"
done
"$PLAYER" -batchmode -raceTrack route-sizzle -raceClip 35 -raceSpeed 12 -raceShots /tmp/sizzle-fast
"$PLAYER" -batchmode -raceTrack route-sizzle -raceClip 35 -raceSpeed 4 \
  -raceReducedMotion -raceShots /tmp/sizzle-reduced
```

The baseline uses the original chase view. The low view lowers the camera to emphasize near-road scenery.
The wide view also widens the lens to bring more scenery into the frame. This is the default on a Route with scenery
at low speed. The view eases back to the standard framing between 5 and 10 m/s. Reduce Motion
uses the original framing at every speed. These previews use the same
rider, distance and time step. They show Unity road guidance in a phone-shaped frame.
Check the Expo HUD and compare frame rate separately in matched device builds.

## Route scenery

`assets/scenery/<route-id>.json` gives a Route a theme (`woods` or `race-night`) and places its landmarks in meters along the lap. `ArtSync` copies it beside the Route. A Route with scenery also gets the low camera, the effort tuck and wind and dust. `RouteScenery.cs` places everything and each theme has its own class.

On a `woods` Route over 4 km, the roadside is built in 60 m stretches within 400 m of the rider and removed beyond 460 m, so at most 100,000 triangles of scenery exist at once. Shorter Routes build all of it when they load. A long `race-night` Route does too: that theme can't build stretches yet.

Barricade is a made-up track. To rebuild it, or to import the other tracks of [the same design](superpowers/specs/2026-12-22-tracks-and-environments-design.md), draw their GPX files into a new folder outside the repo with `python3 assets/source/route-kit/make_concept_routes.py <new folder>`. Barricade was imported with `--width 4.5`.

Sizzle's roadside posts and paving joints are 4 m apart, with trees in place of about half the posts on open stretches. Add `-racePosts 8` to space them wider or `-racePosts 0` to leave them all out.
`-raceEffort 1.3` shows the full tuck and Trail of a push above FTP. The landmarks are the tunnel (452 m), the arch (1132 m),
the canopy (1150 m) and the crowd before the finish line (1450 m).

## The menu stage

Home and the Kennel show the Rig live through the same Unity player. The app sends a `stage` message (`src/race/protocol.ts`); `KennelStage.cs` pauses the race, shows the garage, and gives the screen back on the next `rig` or `frame` message. Signature moves are C# poses in `SignatureMoves.cs`, applied to the Dogs' separate joints.

## Web

`npx expo start --web`, then start a Ride. The app finds the build through `public/unity/race.json` and shows it in an iframe; without it, or if the build speaks an older protocol version, the app uses its 2D pictures. After a change to `src/race/protocol.ts`, run `BuildWebGL` again.

## App and scene versions

To preview a Spill in the Mac player, add `-raceTrack route-sizzle -raceSpill spinout`. The other options are `fishtail`, `wipeout`, `flat`, and `chain`. Rebuild the Unity player to see the animations. Older version 2 players ignore the optional Spill fields.

The app code and the Unity build must speak the same version of `src/race/protocol.ts` (`v` there, `Version` in `RaceMessages.cs`). If they differ, the app switches to 2D and a message at the top says so. On a phone this usually means the dev server runs from a checkout older or newer than the installed build.

## iOS and Android (needs the iOS / Android Build Support modules in Unity Hub)

1. Android: run `ExportAndroid`. It removes the launcher `<intent-filter>` from `unityLibrary/src/main/AndroidManifest.xml`.
2. iOS device: run `npm ci` and `npm run unity:ios` on a Mac with Xcode and Unity iOS Build Support. The script copies the native bridge sources from the installed package, exports the Xcode project, and builds the unsigned device framework into `unity/builds/ios/`. For an editor installed outside Unity Hub's default location, set `UNITY_EDITOR` to the editor executable. For the iOS Simulator, build device and simulator frameworks and combine them into an XCFramework (see the `@azesmway/react-native-unity` README).
3. `npx expo prebuild`, then `npx expo run:ios` / `npx expo run:android`. Expo Go cannot run the race.

Voice Cards use `expo-speech-recognition`, a native module, so they also need a fresh `prebuild` and dev build.

### EAS development build for iPhone

1. Run `npm run unity:ios` to include the current race scene in the build. EAS uploads the generated framework and uses it during iOS prebuild.
2. Run `eas build --platform ios --profile development`. For the first build, sign in to Apple Developer when prompted and choose the registered iPhone for the ad hoc provisioning profile. Register a new iPhone with `eas device:create` before building for it.
3. Open the EAS install link on the registered iPhone. Enable Developer Mode if iOS prompts for it, then run `npx expo start --dev-client` and open the project in the installed app.

## Imported Routes

From the repo root, check and import a GPX with elevation.

```sh
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name" --check
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name"
```

Roads are 12 m wide. For a narrow track, append `--width` in meters (3 to 12) to both commands; 3.2 fits two bikes side by side, or three handlebar to handlebar. Stretches closer together than the width become one road, so a twisty trail needs its real width. Sizzle uses `--width 3.2`; pass it again with `--replace`.

A Route that ends within 40 m of its start becomes a loop: its ends are joined, the app offers a number of laps, and a checkered banner hangs over the line. If the start is in a corner, the line moves to the road just before it. `--check` prints `loop` when this happens.

Routes are limited to 20 km. Use `--from-km` and `--to-km` on both commands to select a section. The importer writes the app catalog and Unity's source assets. `ArtSync.Sync` reads every entry in `assets/runtime/routes.json` and syncs or removes its Unity resource folder. Run it before rebuilding a player. The importer prints the track ID for `-raceTrack`. For example, `-raceTrack route-hairpin-hill -raceShots <dir>` checks the included synthetic Route.

See the [import-route skill](../.claude/skills/import-route/SKILL.md) for preview checks, replacing a Route and removing one.
