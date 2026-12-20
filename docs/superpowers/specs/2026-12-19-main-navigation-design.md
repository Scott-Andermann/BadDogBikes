# Main navigation

Approved from a mockup on 2026-12-19.

**Why:** Home mixed Dog changes, FTP, demo controls and riding. Each now has one obvious place.

## Screens

- **Home:** the Dog, then Ride, Garage, Settings, in that order. Garage shows waiting prizes. Settings shows the trainer's connection.
- **Ride type:** FTP Test, Training Ride, Race, Route Ride. FTP Test is highlighted until the rider has finished one; typing an FTP by hand does not count.
- **Race:** a wheel of tracks and Routes, the spinning map of the chosen one (after San Francisco Rush 2049), laps, and Race.
- **Settings:** trainer, heart rate strap, weight, FTP, voice commands, demo controls. Weight and voice are saved with the Profile.
- **Dog choice** happens only in the Garage. The avatar step is gone.

## Trainer connection

`createSensors` owns one link for the app's lifetime. It reconnects the remembered trainer at launch.
A Training Ride or Race uses the connected trainer, and asks for one if there is none (the pads stay available).
A finished ride calls `release()`, which levels the trainer. Nothing else would end its last ERG target, since the link stays open.

## Approaches

1. **Change the existing screens and the `Screen` union in `App.tsx`** (chosen): smallest change.
2. Add a navigation library: more rework, nothing the rider would see.

## Not included

Reverse (the 3D race can't run a track backward), and any redesign of the Training Ride and Route Ride track screens.

## Build order

1. `src/ble/sensors.ts`: the app-wide connection. Tests: release after ERG; a scan interrupts a reconnect attempt.
2. `Profile`: `voiceCards`, `ftpTested`. Tests: what sets `ftpTested`, and old saves.
3. `src/race/courseOutline.ts`: each course's shape. Tests: not mirrored; open Routes stay open.
4. Screens, then `App.tsx`.
