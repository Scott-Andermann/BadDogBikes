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
| 10 seconds of riding, 30 frames a second | the same with `-raceClip <meters>` to say where it starts; add `-raceClipSize 1290x798` for a wide view | `<dir>/clip-000..299.png` |
| Pictures of the menu stage | `<the same Mac player> -batchmode -stageShots <dir> <file>` | One PNG per line of the file; each line is `<seconds>\|<stage message JSON>` |
| Unity tests | `"$U" -batchmode -projectPath . -runTests -testPlatform EditMode -testResults <file>` | NUnit XML |
| Android export | `-executeMethod RaceBuild.ExportAndroid` | `unity/builds/android` (linked by the bridge's Expo plugin) |
| iOS export | `-executeMethod RaceBuild.ExportIOS` | `unity/builds/ios-export` |

`ArtSync` takes every `dog-`, `bike-`, `head-` and `neck-` model in `assets/runtime` at its newest revision, and pins the tracks (`Tracks`). How to model a part: `assets/source/riders/README.md`. A new item also needs a line in `src/design/itemArt.ts`; `src/kennel/rigArt.test.ts` fails when a catalog item has no model or picture. The track's `build.py` also writes `layout.json`, which `src/race/layouts.ts` imports; `src/race/layouts.test.ts` fails if the app and Unity use different revisions.

## Compare the Overgrowth chase camera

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

`assets/scenery/<route-id>.json` gives a Route a theme (`woods`, `rainforest`, `race-night`, `drive-in`, `low-tide` or `hothouse`) and places its landmarks in meters along the lap. `ArtSync` copies it beside the Route. A Route with scenery also gets the low camera, the effort tuck and wind and dust. `RouteScenery.cs` places everything and each theme has its own class.

The theme also picks the model's sky and ground (`assets/source/route-kit/looks.py`) and the fog and light (`RaceTheme.cs`), so a change of theme needs a re-import. `drive-in` also has tumbleweeds and dust, kept in a small pool that moves with the rider (`SceneryDrift.cs`).

`rainforest` (Overgrowth) uses Blender for the banks, distant trees and canopy. In Unity, `RainforestTheme.cs` places the roadside scenery using the Speed Trap board positions in `racing-line.json` to keep signs visible. `RainforestMesh.cs` maps the four sprite sheets from `assets/source/rainforest-*/v1` onto trunks, boulders, foliage and vines. Run `ArtSync.Sync` after changing the sheets.

Rebuild Overgrowth from `route.json` without a GPX file with `blender --background --factory-startup --python assets/source/route-kit/build_route.py -- assets/source/route-sizzle/v1 assets/runtime/route-sizzle/v1`.

`race-night` has its own sky and grid road (`looks.py`). Its street is a lantern railing, utility cables and painted shop fronts (`NeonShopfront.cs`), built whole at load time. Crit packs `blue-hour-shops-all.png` and `blue-hour-street-props.png` from `assets/source/neon-alley-v1/` into one texture atlas. After changing the sprites, run `python3 assets/source/neon-shops/make_shops.py` (needs Pillow), then `ArtSync.Sync`.

`low-tide` settings also say which side of the road the sea is on, `"sea": "left"` or `"right"`; no other theme takes it. The importer builds the sea and the shore into the model (`assets/source/route-kit/sea_world.py`), so changing the side needs a re-import. Unity adds the railings, beach huts, boats and gulls (`LowTideTheme.cs`). Its lighthouse beam, Ferris wheel and boats stop under Reduce Motion.

`hothouse` (`HothouseTheme.cs`) adds ferns, glowing mushrooms, fireflies and rising embers, and lava that flows down its falls until Reduce Motion holds it still. Its mushrooms, stone Dogs, gate, fire pillars and lava are cutouts from `assets/source/caldera-*/v1`, and its ferns and lianas are Overgrowth's sheets tinted for the night. Run `ArtSync.Sync` after changing a sheet. Its ground slopes from one part of the road to another, so the laps of a spiral sit on one mountainside, and its edge lines glow down the sides of the deck too (`blend` and `lit_edge` in `looks.py`).

On a `woods`, `rainforest`, `drive-in`, `low-tide` or `hothouse` Route over 4 km, the roadside is built in 60 m stretches within 400 m of the rider and removed beyond 460 m, so at most 100,000 triangles of scenery exist at once. Shorter Routes build all of it when they load. A long `race-night` Route does too: that theme can't build stretches yet.

Barricade is a made-up track. To rebuild it, or to import the other tracks of [the same design](superpowers/specs/2026-12-22-tracks-and-environments-design.md), draw their GPX files into a new folder outside the repo with `python3 assets/source/route-kit/make_concept_routes.py <new folder>`. Barricade was imported with `--width 4.5`, Tailspin with 12, Rattlesnake, Dog Bone and Lighthouse Road with 10, and Caldera with 9.

A settings file can also set `"travelScale"` (1 to 4): the Dog covers that many meters of road for each meter ridden, while speed, watts and recorded distance stay what was ridden. It changes the painted Braking Zone, so a change needs a re-import. Overdrive uses 2; it is drawn by `make_concept_routes.py` and imported with the default width.

Overgrowth's paving joints are 4 m apart, with roadside posts at every other joint. Add `-racePosts 8` to space them wider or `-racePosts 0` to leave them all out.
`-raceEffort 1.3` shows the full tuck and Trail of a push above FTP. The landmarks are the tunnel (452 m), the arch (1132 m),
the canopy (1150 m) and the crowd before the finish line (1450 m).

## The menu stage

Home and the Kennel show the Rig live through the same Unity player. The app sends a `stage` message (`src/race/protocol.ts`); `KennelStage.cs` pauses the race, shows the garage, and gives the screen back on the next `rig` or `frame` message. Signature moves are C# poses in `SignatureMoves.cs`, applied to the Dogs' separate joints.

## Web

`npx expo start --web`, then start a Ride. The app finds the build through `public/unity/race.json` and shows it in an iframe; without it, or if the build speaks an older protocol version, the app uses its 2D pictures. On web the app shows the download's progress (the template posts it), gives up after 30 s with neither a higher figure nor more bytes, then allows Unity 10 s to start, and offers to load the scene again. The download counts as complete only when the template has read every build file to its end: Unity's own progress is an estimate from `Content-Length`, which runs out early under `Content-Encoding`, so the figure can wait at 99% while the rest arrives. A file sent without `Content-Length` leaves the total unknown, and the app shows the megabytes received instead. The template keeps the build files in its own Cache API cache (`race-build`), and only after Unity has started from them: Unity's cache and the browser's HTTP cache would both keep a wrong body that came with a 200, such as a proxy page, and every retry would fail on it. For the same reason the frame's page is asked for under a new address on each load. Phones keep one 10 s limit. After a change to `src/race/protocol.ts`, run `BuildWebGL` again.

`BuildWebGL` takes `-webCompression brotli|gzip|none` (default `brotli`) and `-webSize off` (skips the smaller-code setting). It sets its web-only options for the build and puts them back, so a later phone build from the same checkout is unaffected. The only trace is two entries keyed `WebGL` in `ProjectSettings.asset` (`il2cppCodeGeneration`, `managedStrippingLevel`), which no phone target reads; they are committed so a web build leaves `git status` clean. Rebuilding with the same settings gives the same file names, because only `BuildWebGL` uses the committed `Race.unity` as it is (it makes it if missing); the Mac, iOS and Android paths regenerate the scene on every build as before. After changing `BuildRaceScene()`, run `-executeMethod RaceBuild.Setup` and commit the new `Assets/Scenes/Race.unity`, or the web build will not pick the change up. The first build after changing settings or Unity's cache state can differ (that is only a new release).

### Download size (#96)

What changed: Brotli with Unity's decompression fallback, files named by content hash, IL2CPP code generation "Optimize Size" for WebGL (raw `unity.wasm` 37.2 MB to 28.6 MB). Managed stripping is already High and engine code stripping already on, so there was no cut left there. No package or module was removed: a removal affects every platform and the engine already strips what the scene does not use.

Measured 2026-12-22 in Chrome 159 headless (a fresh temporary profile for each run, DevTools protocol), on the M-series Mac that built it. Transfer is the bytes on the wire for everything under `/unity/`. Ready is the time from navigation start to the scene's `ready` message. "Slow" is a local server that limits all responses together to 1.25 MB/s (10 Mbit/s) with 40 ms before each response; its runs load the Unity frame in a bare same-origin page, because at the time the app gave up on Unity after `readyTimeoutMs` (10 s), which a first visit on that link cannot meet (#97 changed this on web).

| Build | Transfer | Ready, unthrottled | Ready, slow |
| --- | --- | --- | --- |
| Before: no compression | 70.8 MB | 3.3 s | 60.1 s |
| Gzip + fallback (+ smaller code) | 27.9 MB | 3.7 s | 26.3 s |
| Gzip, host sends `Content-Encoding` | 27.9 MB | 3.3 s | 25.9 s |
| **Brotli + fallback (chosen)** | **20.6 MB** | 3.8 s | 20.4 s |
| Brotli, host sends `Content-Encoding` | 20.6 MB | 3.4 s | 20.0 s |

Brotli is not slower than Gzip, so it is the choice; the fallback costs about 0.4 s unthrottled and nothing measurable on the slow link. The same numbers came from `npx expo start --web` (cold 20.6 MB, 3.9 s; 20.3 s slow) and from `npx expo export -p web` served statically. Files: loader 0.12 MB, framework 0.07 MB, `.wasm` 6.6 MB, `.data` 13.8 MB, all far under Cloudflare Pages' 25 MiB per file.

Cache, measured in headless Chrome against a local server: a second visit makes no request for the files in `unity/Build`, because the template keeps them in its own cache (see below). A new release has new names; the template fetches them and drops the old entries once the scene has started.

### What each file needs from the host (for #99)

Files are named by the hash of their content, so `index.html` is the only thing that points at a release.

| File | `Cache-Control` | Notes |
| --- | --- | --- |
| `unity/index.html`, `unity/race.json` | `no-cache` (revalidate) | Never cache forever: they name the release. Answer `If-None-Match` and `If-Modified-Since` with 304. |
| `unity/Build/<hash>.loader.js`, `.framework.js.unityweb`, `.wasm.unityweb`, `.data.unityweb` | `public, max-age=31536000, immutable` | Only these may be cached forever, because their name changes with their content. |
| `.unityweb` files | none required | With no `Content-Encoding` Unity unpacks them in the page. If the host sends `Content-Encoding: br` (Brotli build) or `gzip` (Gzip build), the browser unpacks them and starts about 0.4 s faster; Unity checks the file for its marker, so both work from the same build. The header must match the compression, never both. `.wasm.unityweb` as `application/wasm`; the others `application/octet-stream`. |

The template fetches the build files itself and keeps them in the Cache API cache `race-build`, keyed by URL, once Unity has started from them. It asks the network for them with `no-store`, so these `Cache-Control` headers only matter where there is no Cache API (a page that is not secure): there it uses `no-cache`, and the server should answer a conditional request with 304. Unity's own cache is switched off, and the copy it made before is deleted.

Other requirements, from reading the loader and template; not tested under a policy:

- Unity stays on the app's own origin (`/unity/`). The app and the frame post to and accept messages from `window.location.origin` only, and check `source` and `origin` (`UnityLayer.web.tsx`, the template, `RaceHost.jslib`). Checked in Chrome: a message carrying the frame's window but a foreign origin is ignored; the frame embedded from another origin never reaches its embedder.
- Content-Security-Policy: the template has an inline script whose text embeds the file names, so it changes per build (a hash or nonce has to be made at deploy, or the script moved to a file). The template runs the loader, and Unity the framework, as `blob:` scripts (`script-src blob:`). The decompression fallback unpacks in a `blob:` Worker (`worker-src blob:`) and the player needs `'wasm-unsafe-eval'`. The iframe needs `frame-src 'self'`.
- iOS and Android: phone paths are unchanged (they regenerate the scene as before). An iOS export made before and after an earlier version of this change differed only in generated IDs (`build-guid`, `level0` object IDs, entry order in `project.pbxproj`) and the player settings file was identical. Android has no module here; its settings are unchanged, and the only new keys are `WebGL`.

## App and scene versions

To preview a Spill in the Mac player, add `-raceTrack route-sizzle -raceSpill spinout`. The other options are `fishtail`, `wipeout`, `flat`, and `chain`. Rebuild the Unity player to see the animations. Older version 2 players ignore the optional Spill fields.

The app code and the Unity build must speak the same version of `src/race/protocol.ts` (`v` there, `Version` in `RaceMessages.cs`). If they differ, the app switches to 2D and a message at the top says so. On a phone this usually means the dev server runs from a checkout older or newer than the installed build.

## iOS and Android (needs the iOS / Android Build Support modules in Unity Hub)

1. Android: run `ExportAndroid`. It removes the launcher `<intent-filter>` from `unityLibrary/src/main/AndroidManifest.xml`.
2. iOS device: run `npm ci` and `npm run unity:ios` on a Mac with Xcode and Unity iOS Build Support. The script copies the native bridge sources from the installed package, exports the Xcode project, and builds the unsigned device framework into `unity/builds/ios/`. For an editor installed outside Unity Hub's default location, set `UNITY_EDITOR` to the editor executable. For the iOS Simulator, build device and simulator frameworks and combine them into an XCFramework (see the `@azesmway/react-native-unity` README).
3. `npx expo prebuild`, then `npx expo run:ios` / `npx expo run:android`. Expo Go cannot run the race.

Voice Cards use `expo-speech-recognition`, a native module, so they also need a fresh `prebuild` and dev build.

### EAS development build for iPhone

The `development` profile sets `APP_VARIANT=development`. `app.config.js` then names the app "Bad Dog Dev" and gives it the ID `com.baddogbikes.app.dev`, so it installs beside the TestFlight build. The two apps keep separate saved data. Set the same variable for local prebuilds (`APP_VARIANT=development npx expo prebuild`); `npm start`, `npm run ios` and `npm run android` set it already.

1. Run `npm run unity:ios` to include the current race scene in the build. EAS uploads the generated framework and uses it during iOS prebuild.
2. Run `eas build --platform ios --profile development`. For the first build, sign in to Apple Developer when prompted and choose the registered iPhone for the ad hoc provisioning profile. Register a new iPhone with `eas device:create` before building for it.
3. Open the EAS install link on the registered iPhone. Enable Developer Mode if iOS prompts for it, then run `npm start -- --dev-client` and open the project in the installed app.

### TestFlight preview build for iPhone

The `preview` profile makes a standalone build: the app code and the race scene are inside it, so it needs no dev server. It installs beside the development build, which has its own app ID. TestFlight builds expire after 90 days.

Set up once:

1. In App Store Connect, create the app for `com.baddogbikes.app` and an internal TestFlight group that includes you.
2. Create a Team API key with the Admin role. Keep the `.p8` file outside the repo.
3. Put the app's Apple ID number in `submit.preview.ios.ascAppId` in `eas.json`.

#### Build on this Mac

A local build does not count against the EAS build quota. Run:

```sh
npm run testflight
```

The script installs packages, rebuilds the Unity framework if the Unity sources changed since the last build, builds the app with `eas build --local`, and uploads it with `eas submit`. EAS still supplies the signing credentials and build number, so you need to be online and logged in (`eas login`). The Mac also needs Xcode, CocoaPods, fastlane and at least 12 GB of free disk space.

The upload reads `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID` and `EXPO_ASC_ISSUER_ID`. Keep them in `~/.appstoreconnect/env`, which the script loads:

```sh
export EXPO_ASC_API_KEY_PATH="$HOME/.appstoreconnect/private_keys/AuthKey_<key id>.p8"
export EXPO_ASC_KEY_ID="<key id>"
export EXPO_ASC_ISSUER_ID="<issuer id>"
```

When Apple finishes processing the build, install it from the TestFlight app.

Before inviting external testers or submitting to the App Store, follow [App Review without a smart trainer](app-review.md).

To build on EAS servers instead, run `npm ci` and `npm run unity:ios`, set the variables above plus `EXPO_APPLE_TEAM_ID` and `EXPO_APPLE_TEAM_TYPE` (`INDIVIDUAL` or `COMPANY_OR_ORGANIZATION`), then run `eas build --platform ios --profile preview --auto-submit`.

#### Send a JavaScript change without a build

EAS Update sends JavaScript and asset changes to the installed TestFlight build:

```sh
npm run testflight:update -- --message "What changed"
```

The app downloads the update on one launch and runs it on the next, so close and reopen it twice.

An update only reaches builds with the same runtime version, which is a fingerprint of the native code, the app config and the Unity sources (`fingerprint.config.js`). After a change to any of those, the update is not delivered to older builds: run `npm run testflight` instead.

#### Ship the latest code

`bash scripts/ship-testflight.sh` picks for you: it publishes an update if the last build can run the latest `origin/master`, and builds otherwise. Add `--dry-run` to see which, or `--here` to ship the current checkout. In Claude Code, `/ship-testflight` does the same.

Each build and update is recorded as a tag on GitHub, `testflight/build-<number>` or `testflight/update-<UTC time>`, on the commit it shipped. The tag's message holds the runtime version, and the script compares against the newest tag. `npm run testflight` records builds too. `npm run testflight:update` on its own and `eas build` on EAS servers do not record anything.

## Imported Routes

From the repo root, check and import a GPX with elevation.

```sh
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name" --check
python3 scripts/import-route.py ~/Downloads/ride.gpx --name "Route Name"
```

Roads are 12 m wide. For a narrow track, append `--width` in meters (3 to 12) to both commands; 3.2 fits two bikes side by side, or three handlebar to handlebar. Stretches closer together than the width become one road, so a twisty trail needs its real width. Overgrowth uses `--width 3.2` and keeps the ID `route-sizzle` for saved rides. Use the Blender command above to rebuild it in place. The GPX importer derives a new ID from the display name.

A Route that ends within 40 m of its start becomes a loop: its ends are joined, the app offers a number of laps, and a checkered banner hangs over the line. If the start is in a corner, the line moves to the road just before it. `--check` prints `loop` when this happens.

Routes are limited to 20 km. Use `--from-km` and `--to-km` on both commands to select a section. The importer writes the app catalog and Unity's source assets. `ArtSync.Sync` reads every entry in `assets/runtime/routes.json` and syncs or removes its Unity resource folder. Run it before rebuilding a player. The importer prints the track ID for `-raceTrack`. For example, `-raceTrack route-hairpin-hill -raceShots <dir>` checks the included synthetic Route.

See the [import-route skill](../.claude/skills/import-route/SKILL.md) for preview checks, replacing a Route and removing one.
