# Web harness

The web build in Chrome with a fake trainer and heart rate strap, a fast clock and sample Rides. It is added as the page is served, so it is never part of the app.

```sh
npm run web:harness
```

This exports the web app to `build/web-harness/` (not `dist/`), makes the sample Rides, prints a `http://127.0.0.1:<port>/` address and serves until you stop it. Options go after `--`: `--skip-export` serves the last export again, `--dist <folder>` serves another export (such as the base branch's), `--no-seed` starts with no progress, `--pads` adds the on-screen pads and `--port <n>` fixes the port.

### With or without the on-screen pads

The export is what riders get: no on-screen pads and no Demo controls, so a Ride needs the fake trainer. That is the default so that what is tested is what ships. For a journey on the pads, `npm run web:harness -- --pads` exports to its own folder, `build/web-harness/pads`, with `EXPO_PUBLIC_PADS=1`. In a script, `exportWeb({ pads: true })` returns that folder to pass as `openHarness({ dist })`. `--skip-export` serves the last export of the kind asked for.

`npm run web:harness:rides` finishes a Race, a Route Ride, a Training Ride and a Ramp Test with the fake trainer and strap, to check that the harness still matches the app.

## Scripts

`openHarness` gives a Playwright page on Home, in a new temporary profile. Export and seed once first, as `npm run web:harness:rides` or `exportWeb()` and `makeSeed()` do.

```js
const { openHarness } = require('./tooling/web-harness/harness')

const game = await openHarness()
await game.pair() // fake trainer and strap; pair({ strap: false }) for no strap
await game.page.getByRole('button', { name: /^Ride/ }).click()
// ... choose and start a Ride with Playwright ...
await game.setSpeed(60)
await game.page.waitForFunction(() => window.harness.rides().length > 12, null, { timeout: 600000 })
await game.close()
```

## In the page

In any browser on the harness's address, `window.harness` has:

| Helper                                        | What it does                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| `tap(pattern)`                                | Clicks the last enabled button, radio, tab or switch whose label or text matches.   |
| `text()`, `wait(ms)`, `waitFor(pattern)`      | The page's text; waits in real time, whatever the clock does.                       |
| `setSpeed(n)`                                 | The app's time goes `n` times as fast. 60 finishes a 45 minute Ride in 45 s.        |
| `freeze()`, `resume()`, `freezeAt(pattern)`   | Stops the clock, now or when the text appears (`frozen` turns true).                |
| `key(code, down)`                             | Sends a key, such as `Space` for the PEDAL pad.                                     |
| `trainer.watts`                               | Watts to send; `null` follows the app's target. Also `effort`, `maxWatts`, `muted`. |
| `trainer.disconnect()`, `trainer.reconnect()` | Drops the link and lets it back. `strap` has the same, with `bpm` and `muted`.      |
| `rides()`, `profile()`, `files()`             | What the app has saved: Rides newest first, and the FIT and chart files.            |
| `reseed()`                                    | Throws away what was ridden and reloads the sample Rides.                           |

The app forgets a strap it loses: after `strap.reconnect()`, scan for it again in Settings to get heart rate back.

A browser tool that stops a script after 15 s cannot wait for a Ride: call `setSpeed`, return, and poll `rides()` or `text()`.

## Sample Rides

`seed.gen.ts` rides them with the app's own sessions and saves them with its own save code: every Ride type, pads, no strap, two old Rides without a chart, and a first best lap, a slower one and a new best on Barricade. It makes all the data up and reads no Backup or Ride file. The harness loads them only into a browser with nothing saved on that address, or with its own samples.
