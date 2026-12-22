# Support desktop Chrome beside the native apps

The game runs in Chrome on a desktop as well as in the iOS and Android apps. The screens, the Unity scene (a separate WebGL build), keyboard controls, voice commands and saved progress already work on the web. A rider with a laptop on the bike can open a web address, connect a trainer and ride. The phone apps do not change.

## Supported browsers

- Desktop Chrome is the only browser we support.
- Chrome on Android has Web Bluetooth, but nobody has tested it. It stays unverified until someone does.
- iPhone and iPad are not supported in a browser. Every browser there lacks Web Bluetooth, so those riders use the app.

## Web Bluetooth limits

- The rider picks a device in Chrome's own picker, which only opens from a click. The page cannot list nearby devices itself.
- The page must be served over HTTPS. `localhost` also works.
- While the page stays open, a trainer that drops out reconnects without the picker. After a reload, the rider usually has to pair again.

## Saves live in one browser

Progress is stored in the browser. It stays in that browser at that web address. Another browser, another device, a private window or cleared site data starts empty. There are no accounts or cloud sync. The rider can move progress by downloading a backup and restoring it elsewhere; FIT files are not in it.

## Consequences

- The PRD no longer lists web as out of scope. It names the same browsers and limits as this record.
- Switching tabs pauses Training Rides and Races, as leaving the app does on a phone.
- [ADR 0009](0009-few-textures-vertex-colors-first.md) is unchanged. A later decision can revisit it if browser-only models need textures.
