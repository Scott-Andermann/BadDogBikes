# Ride history

Covers PRD story 59, the Ride history part of #12 and the "export from Ride history" part of #15.

**Goal:** every finished or Forfeited Ride is kept on the phone. The rider can open a list of past Rides and export the FIT file again at any time.

## Decisions

1. **On the device only.** No accounts, cloud or sync. FIT files hold one record a second, so they are far below the 1 MB per Ride allowed for. There is no size limit, pruning or delete button yet.
2. **All four kinds are listed:** training Ride, Race, Route Ride and Ramp Test.
3. **FIT files hold measured data only.** Training Rides already record. Races on a trainer start recording in this change. Route Rides, Ramp Tests and Races on the pads have no trainer, so they are listed without a FIT file. Never invent samples for them.
4. **The FIT bytes are the saved file**, encoded once when the Ride ends. The raw sample log is not saved.
5. **Saved as the Ride ends**, before the rider taps anything on the summary.
6. **"Reset save" keeps the history.** It is a demo control for progression; it must not delete real training.
7. Rides from before this change cannot be recovered.

## Storage

- One AsyncStorage key per Ride: `badDogBikes.ride.v1.<id>`. No shared list means no lost updates, and one corrupt entry cannot hide the others. Do not add fields to `Profile`.
- One file per recorded Ride in `Paths.document/rides/`. Store only the file name in the entry: iOS changes the absolute container path on app updates.
- `id` is the finish time in ms. File names must differ for two Rides on one day and read well when shared.
- Write the FIT file first, then the entry. If the file fails, still save the entry without it. If the entry fails, tell the rider. Neither may stop the summary from opening.
- Web has no document directory: entries still save, without FIT files.

## Entry

Common: `version`, `id`, `finishedAtMs` (real time, not the demo day offset), `minutesRidden`, `rep` (total earned), `averageWatts` (null without a recording), `fitFile` (null without one).
By kind, a discriminated union:
- `training`: ride type, Depth, Passes, Challenge count, Boss won, forfeited
- `race`: course, laps, finished, place, field size, seconds
- `route`: route id, laps, finish seconds (null is a Forfeit), whether it was a best
- `ramp`: measured FTP or null

Resolve course and Route names at display time, with a fallback for one that no longer exists.

## Steps

1. **Race recorder.** Record trainer telemetry in `RaceScreen`: one sample a second, real timestamps, none while paused, pauses logged. Put the logic in a small module without React. Hand back `recording` on `RaceResult`, as `RideResult` does. Stop at the finish line, not after the closing seconds on screen.
2. **History module** (`src/app/rideHistory.ts`): pure entry builders, plus save, load (newest first, skipping unreadable entries) and share.
3. **Wire `App.tsx`** at the four finish callbacks. Keep the diff small: `feat/main-nav` and `feat/progression-rework` also edit it.
4. **One Export FIT button** shared by the training summary, the Race summary and history. Summaries export from the recording in memory, so a failed save cannot cost the rider their file. History shares the saved file.
5. **Ride history screen:** newest first. Each row gives kind and name, date, minutes, outcome, Rep and average watts, with Export FIT where there is a file. Include an empty state, a Back button and a virtualized list. Open it from a "Ride history" button on Home. Follow `DESIGN_SYSTEM.md`.
6. **Docs:** add "Ride history" to `GLOSSARY.md`.

## Tests

Load the `write-good-tests` skill first. Worth testing:
- Recorder: pauses, one sample a second, and its output decodes as a FIT file with the right times.
- History: save then load, newest first, a corrupt entry skipped, a FIT write failure still saving the entry, two Rides on one day keeping separate files.
- Entry builders: Forfeits, and a Race left early.

No tests for static UI.

## Done when

- `npm run typecheck`, `lint`, `format:check` and `npm test -- --ci` pass.
- In the running iOS app: finish or quit a Ride, see it in history, restart the app, see it still there, and open the share sheet from its row.
