# Building the Unity race scene

The race scene is a Unity 6 project in `unity/BadDogRace`. Everything is driven by batch-mode entry points in `Assets/Editor/RaceBuild.cs`; there is no hand-edited scene.

```sh
U="/Applications/Unity/Hub/Editor/6000.7.1f1/Unity.app/Contents/MacOS/Unity"
cd unity/BadDogRace
```

| Goal | Command | Output |
| --- | --- | --- |
| Copy art from `assets/runtime` into the project | `"$U" -batchmode -quit -projectPath . -executeMethod ArtSync.Sync` | `Assets/Resources/{Riders,Tracks}` |
| Web demo (Expo web) | `"$U" -batchmode -quit -projectPath . -executeMethod RaceBuild.BuildWebGL` | `public/unity/` (git-ignored) |
| Mac preview player | `"$U" -batchmode -quit -projectPath . -executeMethod RaceBuild.BuildMac` | `unity/builds/mac/` |
| Screenshots of the attract loop | `unity/builds/mac/BadDogRace.app/Contents/MacOS/BadDogRace -batchmode -raceShots <dir>` | `<dir>/shot-0..6.png`; add `-raceTrack blue-hour` for the other track |
| Unity tests | `"$U" -batchmode -projectPath . -runTests -testPlatform EditMode -testResults <file>` | NUnit XML |
| Android export | `-executeMethod RaceBuild.ExportAndroid` | `unity/builds/android` (linked by the bridge's Expo plugin) |
| iOS export | `-executeMethod RaceBuild.ExportIOS` | `unity/builds/ios-export` |

Art revisions are pinned in `ArtSync` (`Riders`, `Tracks`). The track's `build.py` also writes `layout.json`, which `src/race/layouts.ts` imports; `src/race/layouts.test.ts` fails if the app and Unity use different revisions.

## Web

`npx expo start --web`, then start a Ride. The app finds the build through `public/unity/race.json` and shows it in an iframe; without it, the Ride uses the 2D strip.

## iOS and Android (needs the iOS / Android Build Support modules in Unity Hub)

1. Android: run `ExportAndroid`. It removes the launcher `<intent-filter>` from `unityLibrary/src/main/AndroidManifest.xml`.
2. iOS: run `ExportIOS`, open `unity/builds/ios-export/Unity-iPhone.xcodeproj`, then:
   - select the `Data` folder and tick Target Membership → `UnityFramework`;
   - set `Libraries/Plugins/iOS/NativeCallProxy.h` to Public in `UnityFramework`;
   - build the `UnityFramework` scheme and copy `UnityFramework.framework` to `unity/builds/ios/`.
   - For the iOS Simulator, build device and simulator frameworks and combine them into an XCFramework (see the `@azesmway/react-native-unity` README).
3. `npx expo prebuild`, then `npx expo run:ios` / `npx expo run:android`. Expo Go cannot run the race.

## Imported Routes

From the repo root, check and import a GPX with elevation.

```sh
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name" --check
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name"
```

Routes are limited to 20 km. Use `--from-km` and `--to-km` on both commands to select a section. The importer writes the app catalog and Unity's source assets. `ArtSync.Sync` reads every entry in `assets/runtime/routes.json` and syncs or removes its Unity resource folder. Run it before rebuilding a player. The importer prints the track ID for `-raceTrack`. For example, `-raceTrack route-hairpin-hill -raceShots <dir>` checks the included synthetic Route.

See the [import-route skill](../.claude/skills/import-route/SKILL.md) for preview checks, replacing a Route and removing one.
