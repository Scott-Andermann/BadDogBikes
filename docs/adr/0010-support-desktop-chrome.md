# Support desktop Chrome beside the native apps

The game runs in Chrome on a desktop as well as in the iOS and Android apps. The screens, the Unity scene (a separate WebGL build), keyboard controls, voice commands and saved progress already work on the web. A rider with a laptop on the bike can open a web address, connect a trainer and ride. The phone apps do not change.

## Supported browsers

- Desktop Chrome is supported.
- Chrome on Android has Web Bluetooth, but nobody has tested it. It stays unverified until someone does.
- iPhone and iPad are not supported in a browser. Every browser there lacks Web Bluetooth, so those riders use the app.
- Other desktop browsers are not supported.

## Web Bluetooth limits

- The rider picks the device from Chrome's picker. The page cannot scan or connect on its own.
- The page must be served over HTTPS. `localhost` also works.
- After a reload, Chrome may not remember the trainer. If it does not, the rider pairs again.
- A trainer that lacks FTMS control still cannot be driven, as in the app.

## Saves live in one browser

Progress is stored in the browser. It stays in that browser at that web address. Another browser, another device, a private window or cleared site data starts empty. There are no accounts or cloud sync, so a save cannot move between them.

## Consequences

- The PRD no longer lists web as out of scope. It names the same browsers and limits as this record.
- The Ramp Test stays simulated on every platform.
- Switching tabs pauses Training Rides and Races, as leaving the app does on a phone.
- [ADR 0009](0009-few-textures-vertex-colors-first.md) is unchanged. A later decision can revisit it if browser-only models need textures.
