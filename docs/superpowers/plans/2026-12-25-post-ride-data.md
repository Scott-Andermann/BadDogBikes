# Post-ride Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show milestones, charts and a best-lap comparison after every trainer Ride, and progress over time in the Records Hall.

**Architecture:** The recorders save more with each one-second sample. When a Ride ends, one function turns the recording into small totals in the history entry and a chart file beside the FIT file. Summaries, Ride history and the Records Hall all read those two, so a fresh Ride and an old one take the same path.

**Tech Stack:** Expo 58, React Native 0.88, TypeScript, Jest, AsyncStorage, IndexedDB on web. No new dependency.

**Spec:** [2026-12-25-post-ride-data-design.md](../specs/2026-12-25-post-ride-data-design.md). R and S numbers below refer to its Security review.

## Global Constraints

- No new dependency and no new network access.
- `src/core` stays free of React, Expo and Bluetooth. Pass time in as a parameter.
- Pad Rides (`trainerActiveSeconds` null) never count toward a best, total, Load or milestone.
- Heart rate is stored only in FIT and chart files, never in the history entry, profile or Backup.
- Every new entry field is optional and is added to `src/app/backupSchema.ts` in the same task.
- Copy uses GLOSSARY.md terms. The names are "Weighted power", "Intensity" and "Load", never NP, IF or TSS.
- Zones split at 55, 75, 90, 105 and 120% of FTP. Power durations are 5, 15, 60, 300, 600 and 1200 s.
- Load the `write-good-tests` skill before writing tests. Static UI gets no test.
- Before each commit: `npm run typecheck && npm run lint && npm run format:check && npm test -- --ci`.
- Check journeys in the web build, not the iOS simulator. Put before and after images in PRs 2 and 3.

## Review Focus

1. The trainer drops out for 20 s in the middle of a hard effort: no power best spans the gap. (Task 3)
2. The strap loses contact for part of the Ride: the average uses only real readings, and the line has a gap. (Task 3)
3. The rider quits seconds after starting: the summary opens with no charts and no error. (Task 5)
4. Two Rides end close together while storage is slow: the second sees the first as past. (Task 6)
5. A saved Ride's course has since been removed from the app: its summary still opens. (Task 8)

## Files

| File | Responsibility |
| --- | --- |
| `src/core/ride-seconds.ts` | Turns a recording into one row per ridden second |
| `src/core/ride-metrics.ts` | Numbers, zones and power bests from those rows |
| `src/core/fit-read.ts` | Reads FIT files this app wrote |
| `src/app/rideChart.ts` | The chart file: build, encode, read safely, name |
| `src/app/bestLap.ts` | Best lap rules, lap traces and the comparison |
| `src/app/climbs.ts` | Finds climbs on a Route and times them |
| `src/app/milestones.ts` | Which milestones a Ride earned, and their words |
| `src/app/progress.ts` | Weekly Load, totals and best power for the Records Hall |
| `src/app/charts/` | `geometry.ts` (pure) and the chart views |
| `src/app/RideDetail.tsx` | The panels shared by all four summaries |
| `src/app/peakWatch.ts` | Live best-power callouts |
| `modules/ride-backup-exclusion/` | iOS: keeps the `rides` folder out of iCloud |
| `tooling/withRideBackupRules.js` | Android: the same for app backup |

---

# PR 1: Recording

Branch: `t3/post-ride-data-upgrade`, with the spec and this plan as the first commit. Nothing visible changes except the "Delete this Ride" button and two lines of text.

### Task 1: Safe sensor readings, and heart rate in every sample (R1)

**Files:**
- Modify: `src/ble/trainer.ts` (the `data` handler, `getHeartRate`, `setHeartRate`)
- Test: `src/ble/trainer.test.ts`

**Interfaces:**
- Produces: `TrainerTelemetry.heartRateBpm` filled from the strap, or from the trainer when there is no strap. Absent without a reading in the last 5 s.

A reading outside the limits is treated as one the device never sent. Cadence then follows the existing rule: the last good value for 3 s, then 0.

- [ ] **Step 1: Write the failing tests**, using the file's existing fake radio:
  - `test('puts the strap reading into each power sample')`: strap 151 gives a sample with `heartRateBpm: 151`. With no reading for 6 s, `'heartRateBpm' in sample` is `false`.
  - `test.each([0, 29, 251, 300, 65_535])('ignores a heart rate of %i')`: after a good 150, `getHeartRate()` is still 150.
  - `test('keeps a FIT file whole when the trainer reports cadence 300')`: send 90 rpm, then 300, then 91. `buildRideFit` over the heard samples doesn't throw, and the cadences are `[90, 90, 91]`.
- [ ] **Step 2: Run** `npx jest src/ble/trainer.test.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Export `const sensorLimits = { heartRate: { min: 30, max: 250 }, cadence: { max: 254 } } as const` from `src/core/trainer-link.ts` and apply it to both heart rate sources and to cadence. The existing test "never uses strap readings as trainer samples" protects against a strap reading creating a power sample. Keep that assertion, and update only its expected sample.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `Save heart rate, and ignore readings no FIT file can hold`

### Task 2: Record the moment around each sample

**Files:**
- Modify: `src/core/ride-fit.ts`, `src/core/ride-recorder.ts`, `src/game/rideSession.ts`, `src/route/slope.ts`, `src/app/RaceScreen.tsx`, `src/app/RouteRideScreen.tsx`, `src/app/RampTestScreen.tsx`
- Test: `src/__tests__/ride-recorder.test.ts`, `src/game/rideSession.test.ts`

**Interfaces:**
- Produces, in `ride-fit.ts`:

```ts
export type SampleContext = {
  targetWatts?: number
  /** The Ride or Race clock, and meters along the course on the same scale as its laps. Absent in a Race's warm-up. */
  rideSeconds?: number
  courseMeters?: number
  speedKmh?: number
  elevationMeters?: number
  gapSeconds?: number
  place?: number
}
export type MomentKind = 'challenge' | 'recovery' | 'shortcut' | 'card' | 'rivalAttack' | 'spill' | 'trap'
export type RideMoment = { kind: MomentKind; atMs: number; label?: string }
export type RideSample = TrainerTelemetry & SampleContext & { distanceMeters?: number; distanceOnly?: boolean }
// RideRecording gains: moments?: readonly RideMoment[]
```

- Produces: `recorder.setContext(context: SampleContext): void` (replaces the last one) and `recorder.mark(kind: MomentKind, label?: string): void`. Both do nothing while paused or stopped.
- Produces: `routeElevation(layout: RouteLayout, meters: number): number` in `slope.ts`, in meters above the start. It wraps on a loop, and sums `slopes × stepMeters` once per layout, cached in a `WeakMap`.

- [ ] **Step 1: Write the failing tests:**
  - Recorder: each sample carries the context set just before it. `mark` during a pause adds nothing. `mark` uses the recorder's clock, not the trainer's.
  - Session: in a simulated Threshold Ride, every Challenge sample's `targetWatts` equals the Plan's watts for that phase, and there is one `challenge` moment per Challenge.
- [ ] **Step 2: Run** `npx jest src/__tests__/ride-recorder.test.ts src/game/rideSession.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the recorder and session. The session keeps its own sample list, so add the fields and moments there. `targetWatts` is the Plan's watts, not a Shortcut's raised target.
- [ ] **Step 4: Wire the screens**, calling `setContext` right after each simulation step:
  - Race: `rideSeconds` = `race.t`, `courseMeters` = the Dog's `meters`, `gapSeconds` from `gaps.behind`, `place`, `speedKmh`, and `elevationMeters` on a Route. In the warm-up, only `speedKmh`.
  - Race moments: `card` with the card's name when played; `rivalAttack` with the rival's name when its `move.kind` becomes `attack`; `spill` when the Dog's `traps.spill` starts.
  - Route Ride: `rideSeconds` = `s.seconds`, `courseMeters` = `s.meters`, speed, elevation, and `trap` and `spill` moments.
  - Ramp Test: `targetWatts` from `view().targetWatts`, left out in the warm-up.
- [ ] **Step 5: Run** the full check from Global Constraints. Expected: PASS.
- [ ] **Step 6: Commit** `Record targets, place, gap, elevation and moments with each sample`

### Task 3: Ridden seconds and ride numbers (R2)

**Files:**
- Create: `src/core/ride-seconds.ts`, `src/core/ride-metrics.ts`
- Test: `src/core/ride-metrics.test.ts`

**Interfaces:**

```ts
// ride-seconds.ts
export type RideSecond = SampleContext & {
  /** Ridden seconds from the start; pauses take no time. */
  t: number
  watts: number | null
  cadenceRpm: number | null
  heartRateBpm: number | null
  /** True on the first row after a pause, or after more than 3 s of silence. */
  broken?: true
}
export function rideSeconds(recording: RideRecording): RideSecond[]

// ride-metrics.ts
export const peakSeconds = [5, 15, 60, 300, 600, 1200] as const
export type PeakSeconds = (typeof peakSeconds)[number]
export type Peaks = Partial<Record<PeakSeconds, number>>
export type RideNumbers = {
  ridingSeconds: number
  averageWatts: number
  weightedWatts: number | null // null under 600 s
  intensity: number | null // a share: 0.9 is 90%
  load: number | null
  workKj: number
  zoneSeconds: [number, number, number, number, number, number]
}
export const maxCountedWatts = 2500
export function rideNumbers(rows: readonly RideSecond[], ftp: number): RideNumbers | null
export function powerPeaks(rows: readonly RideSecond[]): Peaks
/** The best average at each duration, for the power curve. */
export function powerCurve(rows: readonly RideSecond[], durations: readonly number[]): (number | null)[]
export function averageOf(rows: readonly RideSecond[], field: 'watts' | 'heartRateBpm', from?: number, to?: number): number | null
```

Rules the types don't show:
- A gap of up to 3 s between samples repeats the last row's readings. A longer gap adds no rows, and the next row is `broken`.
- Watts above 2,500 become `null`, and so do `distanceOnly` rows. A `null` ends a power window, as `broken` does.
- Weighted power uses only full 30 s windows without a break. Under 600 ridden seconds, `weightedWatts`, `intensity` and `load` are all null.
- Zone lower limits are inclusive: exactly 55% is zone 2. All watts are whole numbers.
- `rideNumbers` returns null when no row has watts.

- [ ] **Step 1: Write the failing tests:**

```ts
expect(rideNumbers(steady(250, 3600), 250)).toMatchObject({ weightedWatts: 250, intensity: 1, load: 100, workKj: 900 })
```

  - 600 s at 200 W alternating with 600 s at 300 W, twice: average 250, and `weightedWatts` from 262 to 266.
  - 299 s at 300 W, 20 s of silence, 299 s at 300 W: `powerPeaks` has no `300` key, and `60` is 300.
  - The same with a pause in place of the silence.
  - One 3,000 W sample in a steady 200 W Ride: the `5` peak is 200.
  - Heart rate present for only 10 of 60 rows: `averageOf` is the mean of those 10, and the other rows are null.
  - 137, 138, 187, 188, 224, 225, 262, 263, 299 and 300 W at FTP 250, one second each: `zoneSeconds` is `[1, 2, 2, 2, 2, 1]`.
- [ ] **Step 2: Run** `npx jest src/core/ride-metrics.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Use running sums for peaks, restarted at each break, so an hour is one pass per duration.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `Add ride numbers: weighted power, Load, zones and power bests`

### Task 4: Best lap and climbs in the entry

**Files:**
- Create: `src/app/bestLap.ts`, `src/app/climbs.ts`
- Test: `src/app/bestLap.test.ts`, `src/app/climbs.test.ts`

**Interfaces:**

```ts
// bestLap.ts
export type BestLap = {
  seconds: number
  /** Where the lap began, on the scale of rideSeconds and courseMeters. */
  startSeconds: number
  startMeters: number
  lapMeters: number
  solo: boolean
  road: string
}
export function roadOf(course: RaceTrackId): string | null // null when the course no longer exists
export function bestLapOf(input: {
  lapTimes: readonly number[]; lapMeters: number; solo: boolean; road: string
  /** A Time Trial's run-up lap, which lapTimes leaves out. */
  runUp?: { seconds: number; meters: number }
}): BestLap | null

// climbs.ts
export type Climb = { startMeters: number; endMeters: number; slope: number }
export type ClimbTime = { startMeters: number; endMeters: number; seconds: number; averageWatts: number | null }
export function climbsOf(layout: RouteLayout): Climb[]
/** The fastest time up each climb over every lap. A climb not ridden to its top is left out. */
export function climbTimes(layout: RouteLayout, rows: readonly RideSecond[]): ClimbTime[]
```

- `roadOf` is `layoutRevision(route)` for a Route and `flat-<lapMeters>` for a Region track, whose Races are flat.
- A climb is the longest stretch of 300 m or more averaging at least 3%. It may contain a dip of up to 100 m. It never crosses the finish line.

- [ ] **Step 1: Write the failing tests:**
  - `bestLapOf` with laps `[60, 50, 55]` and 1000 m gives `startSeconds: 60, startMeters: 1000`. With a run-up of 20 s and 1000 m, it gives 80 and 2000. No laps gives null.
  - `climbsOf` on a made-up layout with 400 m at 5%, 50 m at −2% and 200 m at 5% finds one climb of 650 m. It finds nothing in 250 m at 8%.
  - `climbTimes` over two laps keeps the faster one.
- [ ] **Step 2: Run** `npx jest src/app/bestLap.test.ts src/app/climbs.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In a Time Trial `courseMeters` starts at `lengthMeters − 200`, so `runUp.meters` is `lengthMeters` and `runUp.seconds` is the run-up's own time. `routeRideEnd` must pass that time on, as `result.runUpSeconds?: number`.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `Find a Ride's best lap and climb times`

### Task 5: The chart file and the new entry fields (R3, R5, R6, R8)

**Files:**
- Create: `src/app/rideChart.ts`
- Modify: `src/app/rideHistory.ts`, `src/app/backupSchema.ts`, `src/app/profile.ts` (`runUpSeconds`), `src/app/rideResults.ts`, `src/app/RouteRideScreen.tsx`, `App.tsx`
- Test: `src/app/rideChart.test.ts`, `src/app/rideHistory.test.ts`, `src/app/backupRealRides.test.ts`

**Interfaces:**

```ts
// rideChart.ts
export type ChartMoment = { kind: MomentKind; t: number; label?: string }
export type GhostTrace = { seconds: number; points: { t: number; meters: number; watts: number; speedKmh: number }[] }
export type RideChart = { rideId: number; rows: RideSecond[]; moments: ChartMoment[]; ghostBefore?: GhostTrace }
export const chartFileName = (rideId: number): string => `badDogBikes-ride-${rideId}.json`
export function buildChart(rideId: number, recording: RideRecording, ghostBefore?: GhostLap | null): RideChart
export function encodeChart(chart: RideChart): Uint8Array
/** Null for anything missing, damaged, too big or belonging to another Ride. Never throws. */
export function decodeChart(rideId: number, bytes: Uint8Array): RideChart | null
export function loadChart(rideId: number, files?: RideFiles | null): Promise<RideChart | null>

// rideHistory.ts: added to Common, all optional
riderFtp?: number
riderKg?: number
numbers?: RideNumbers
/** Absent: never worked out. Empty: worked out, and nothing to show. */
peaks?: Peaks
bestLap?: BestLap
climbs?: ClimbTime[]
hasHeartRate?: boolean
milestones?: Milestone[] // the type comes in Task 9; leave this line out until then

export type SavedRide = { entry: RideEntry; chart: RideChart | null; past: RideEntry[] }
export type RiderNow = Pick<Profile, 'ftp' | 'riderKg'>
```

- The file is `{ version: 1, rideId, columns, moments, ghostBefore? }`. `columns` holds one array per `RideSecond` field, all the same length, with null for a missing value. A column that is all null is left out.
- Limits: 8 MB, 86,400 rows, 10,000 moments, labels of 100 characters. Check the byte length before parsing, then use the parsers in `backupParse.ts`.
- The four `record…` functions gain a `rider: RiderNow` argument. `App.tsx` passes the profile from before the Ride.
- `routeRideEnd` gains `ghostBefore?: GhostLap | null`: the Ghost as it was when the Ride started. It goes to the chart file only, and is removed from the entry as `recording` is.
- Save order: FIT file, entry, chart file. `bestLap` is set only when the Ride finished; a finished Time Trial counts. On pads, set none of the new fields.

- [ ] **Step 1: Write the failing tests:**
  - A chart with nulls, a break and moments comes back equal from `decodeChart(id, encodeChart(chart))`.
  - `decodeChart` gives null for another Ride's id, cut-off bytes, columns of different lengths, and 8 MB + 1 byte.
  - When `files.write` rejects for the chart name only, the entry is saved and still names its FIT file.
  - In `backupRealRides.test.ts`, pass the new arguments and extend its round-trip assertion: the restored entry equals the saved one, including `numbers`, `peaks`, `bestLap` and `climbs`. Its "at once" and "nonsense" cases then cover very short Rides and 32,767 W.
  - `JSON.stringify(entry)` for a strap Ride has no `heartRateBpm`.
- [ ] **Step 2: Run** `npx jest src/app/rideChart.test.ts src/app/rideHistory.test.ts src/app/backupRealRides.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, with a parser in `backupSchema.ts` for each new field. Watts use the existing `watts` limit, `load` is 0 to 100,000, and `road` is up to 100 characters.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `Keep a chart file and ride totals with each Ride`

### Task 6: One saved Ride for every summary, and power bests from old Rides (R7)

**Files:**
- Create: `src/core/fit-read.ts`
- Modify: `src/core/fit-export.ts` (export `crc16`), `src/app/rideHistory.ts`, `App.tsx`
- Test: `src/core/fit-read.test.ts`, `src/app/rideHistory.test.ts`

**Interfaces:**

```ts
// fit-read.ts: null for any file this app did not write
export function readRideFit(bytes: Uint8Array): RideSample[] | null

// rideHistory.ts
/** Waits for `pending`, loads the past Rides, then saves this one. Never rejects. */
export function keepRide(entry: RideEntry, recording: RideRecording | undefined, options: { pending: Promise<void>; ghostBefore?: GhostLap | null; tell?: (title: string, message: string) => void }): Promise<SavedRide>
/** Adds `peaks` to trainer Rides that lack it, one file at a time. */
export function fillInPeaks(files?: RideFiles | null): Promise<void>
```

- `past` holds every Ride with an earlier `finishedAtMs`, newest first.
- `App.tsx` passes `pendingRideSaves.current` as `pending`, and keeps the returned promise in the summary screen's state as `saved`.
- `App.tsx` runs `trackRideSave(fillInPeaks())` once at launch.
- `readRideFit` accepts up to 8 MB. It checks the header, data length and both checksums before reading any message, then only the six message layouts `encodeFitActivity` writes. Every read is checked against the data length.
- A file that can't be read gets `peaks: {}`, so it isn't tried again. A Ride without a FIT file is left alone.

- [ ] **Step 1: Write the failing tests:**
  - `readRideFit(buildRideFit(...).bytes)` returns the same watts, cadence, heart rate and whole-second times, including across a pause.
  - It returns null for one changed byte, for every shortened length of a small file, and for an empty array.
  - Two `keepRide` calls, the second made before the first settles: the second's `past` contains the first.
  - `fillInPeaks` with three stored Rides, the middle file damaged: the outer two get the right `60` peak, the middle one gets `{}`, and a second run reads no files.
- [ ] **Step 2: Run** `npx jest src/core/fit-read.test.ts src/app/rideHistory.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `fillInPeaks` re-reads each entry just before writing it, so it can't bring back a Ride deleted meanwhile.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `Fill in power bests from saved FIT files`

### Task 7: Delete a Ride, and keep files private (S1, S2, R9, R10)

**Files:**
- Create: `modules/ride-backup-exclusion/` (same layout as `modules/silent-mode`), `tooling/withRideBackupRules.js`
- Modify: `src/app/rideHistory.ts`, `src/app/RideHistoryScreen.tsx`, `src/app/backup.ts`, `src/app/BackupPanel.tsx`, `src/app/ExportFitButton.tsx`, `src/app/exportRideFit.native.ts`, `src/app/deviceFiles.native.ts`, `app.json`
- Test: `src/app/rideHistory.test.ts`, `src/app/backup.test.ts`

**Interfaces:**
- Produces: `deleteRide(entry: RideEntry, files?: RideFiles | null): Promise<boolean>`. It removes the entry first, then both files. False means the entry is still there.
- Produces: `excludeFromBackup(folderUri: string): Promise<void>` from the module. It does nothing where the module is missing.

- [ ] **Step 1: Write the failing tests:**
  - `deleteRide` removes that entry and its two files, and leaves another Ride from the same day alone.
  - If a file can't be removed, the entry is still gone and the result is true.
  - A restore that drops a Ride removes its chart file as well as its FIT file.
- [ ] **Step 2: Run** `npx jest src/app/rideHistory.test.ts src/app/backup.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the storage changes, then the button at the bottom of an opened Ride:
  - Button: "Delete this Ride"
  - Heading: "Delete this Ride?"
  - Text: "Its numbers, charts and FIT file are removed from this device. You keep the Rep and Chain it earned. This can't be undone."
  - Buttons: "Delete Ride" and "Keep it"
- [ ] **Step 4: Add the privacy text and cleanup:**
  - Under Export FIT when `hasHeartRate`: "This file includes your heart rate."
  - In the Backup panel, replace "FIT files are not included." with "It includes your weight. Charts, heart rate and FIT files are not included."
  - Before each phone export, delete cached files whose names match `badDogBikes-*.fit`.
- [ ] **Step 5: Add the iOS module.** Set `isExcludedFromBackup` on the `rides` folder with `URLResourceValues`. Call it from `deviceFiles.native.ts` after the folder is created, and once at launch if the folder exists. A failure must not stop the write.
- [ ] **Step 6: Add the Android plugin.** Write `res/xml/ride_backup_rules.xml` (`full-backup-content`) and `res/xml/ride_data_extraction_rules.xml` (`cloud-backup` only, so moving to a new phone still works). Both exclude `domain="file" path="rides/"`. Set `android:fullBackupContent` and `android:dataExtractionRules` on the application, and add the plugin to `app.json`.
- [ ] **Step 7: Check the native parts.** Run `npx expo prebuild --no-install` in a scratch copy of the repo and confirm the manifest and both XML files. In a new iOS development build, finish a Ride and read the folder's `isExcludedFromBackup` value in the debugger. If no device build is available, say so in the PR.
- [ ] **Step 8: Commit** `Let riders delete a Ride, and keep Ride files out of cloud backups`

**Finish PR 1:** ride each of the four Ride types in the web build on pads, and confirm the summaries look as before. Check on a real trainer and strap that the exported FIT file shows heart rate. That needs the rider's hardware, so ask them.

---

# PR 2: Summaries

Branch from PR 1.

### Task 8: Compare the best lap with the best ever

**Files:**
- Modify: `src/app/bestLap.ts`, `src/app/recordsHall.ts`
- Test: `src/app/bestLap.test.ts`, `src/app/recordsHall.test.ts`

**Interfaces:**

```ts
export type CourseLap = { ride: RideEntry; seconds: number; solo: boolean; lap: BestLap | null }
/** The one rule for a best lap: finished, on a trainer, and on the road as it is now. */
export function fastestLap(rides: readonly RideEntry[], course: RaceTrackId, only?: { solo: true }): CourseLap | null
export type LapTrace = { seconds: number; lapMeters: number; points: { t: number; meters: number; watts: number | null; heartRateBpm: number | null; elevationMeters: number | null }[] }
export function lapTrace(chart: RideChart, lap: BestLap): LapTrace | null
export type Stretch = { fromMeters: number; toMeters: number; seconds: number; watts: [now: number | null, best: number | null]; road: 'climb' | 'descent' | 'flat' }
export type LapComparison = { gaps: { meters: number; seconds: number }[]; gained: Stretch | null; lost: Stretch | null }
/** Positive seconds: this lap is ahead. */
export function compareLaps(now: LapTrace, best: LapTrace): LapComparison
export type BestLapView = {
  now: { seconds: number; averageWatts: number | null; averageHeartRate: number | null; averageKmh: number }
  best: (CourseLap & { averageWatts: number | null; averageHeartRate: number | null }) | null
  bestSolo: CourseLap | null // only when best came from a Race and this Ride was solo
  comparison: LapComparison | null
}
export function bestLapView(saved: SavedRide, load: (rideId: number) => Promise<RideChart | null>): Promise<BestLapView | null>
```

- An old entry without `bestLap` counts by its `lapTimes`, or its total time for one lap. Its lap length must be within 1 m of today's. It has `lap: null`, so it has no chart.
- If the best solo lap has no chart, and `ghostBefore.seconds` is within 0.05 s of it, use the Ghost's trace.
- `lapTrace` interpolates the lap's ends, so its first point is `{ t: 0, meters: 0 }` and its last is exactly `seconds` and `lapMeters`. It is null if the chart doesn't cover the lap.
- `gaps` has 101 evenly spaced points. A stretch is the 20% of the lap with the biggest change, in 1% steps. It is null under 0.2 s. A mean slope of 2% or more is a climb, and −2% or less a descent.
- A Ride that was quit compares its completed laps, though they set no best.
- `recordsFromRides` uses `fastestLap` for `raceLapBests`.

- [ ] **Step 1: Write the failing tests:**
  - Two 1000 m traces, equal except this one takes 5 s less between 200 and 400 m: the final gap is +5, `gained` is 200–400 m, and `lost` is null.
  - A Race lap beats a solo lap on the same course, and the reverse. A pad Ride, a quit Ride and a changed road never win. A finished Time Trial can.
  - Beating a best compares it with the old one, not with itself. Reopening that Ride after a third, faster Ride gives the same answer.
  - Reopening a Ride whose course was removed gives null and doesn't throw.
  - A best with no chart gives `best` set and `comparison` null.
  - In the Records Hall, a pad lap no longer counts and a Time Trial lap does.
- [ ] **Step 2: Run** `npx jest src/app/bestLap.test.ts src/app/recordsHall.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `Compare the best lap with the rider's best ever`

### Task 9: Milestones

**Files:**
- Create: `src/app/milestones.ts`
- Modify: `src/app/rideHistory.ts` (`milestones` field, set in `keepRide`), `src/app/backupSchema.ts`
- Test: `src/app/milestones.test.ts`

**Interfaces:**

```ts
export type MilestoneKind = 'bestLap' | 'routeBest' | 'powerAllTime' | 'bossDepth' | 'courseWin' | 'power90Days' | 'longestRide' | 'rideCount' | 'distance' | 'chainGoal'
export type Milestone = { kind: MilestoneKind; value: number; seconds?: PeakSeconds; name?: string; previous?: number; previousAtMs?: number }
export function milestonesOf(entry: RideEntry, past: readonly RideEntry[]): Milestone[]
export function describeMilestone(m: Milestone): { title: string; detail: string | null }
```

- The order is the order of `MilestoneKind`. Trainer Rides only, except `chainGoal`.
- `bestLap` and `routeBest` need a previous time to beat. A first time on a course earns neither.
- Power needs three past trainer Rides with a non-empty `peaks`. A duration that beats the all-time best gives `powerAllTime` only, not `power90Days` as well. The duration with the biggest percentage gain leads its group; the others go to the end of the list. "90 days" is 90 × 24 h before `finishedAtMs`.
- `longestRide` needs three past trainer Rides and at least one more whole minute.
- Totals use trainer Rides. One Ride that passes two distance marks shows only the higher.
- `chainGoal` needs to know the goal was reached on this Ride. Add `chainGoalMet?: boolean` to `Earnings`, set in `earn` when `ridesThisWeek` goes from below the goal to at it, and parse it in the Backup.

- [ ] **Step 1: Write the failing tests:**
  - The first three trainer Rides earn no power milestone; the fourth does when it beats them.
  - A 10 min best of 256 W, against 249 W 34 days ago and 262 W 200 days ago, gives `power90Days` with `previous: 249` and no `powerAllTime`.
  - Three all-time durations in one Ride: only the biggest gain comes before `bossDepth`.
  - A Ride that takes the total from 240 to 510 km earns `distance` 500 only. A pad Ride earns none.
  - An ordinary Ride earns `[]`.
- [ ] **Step 2: Run** `npx jest src/app/milestones.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Titles follow the mockup: "Best 10 min in 90 days: 256 W" with "7 W more than 21 Nov".
- [ ] **Step 4: Run** it, plus `npx jest src/app/backupRealRides.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `Award milestones when a Ride is saved`

### Task 10: Chart views

**Files:**
- Create: `src/app/charts/geometry.ts`, `src/app/charts/LineChart.tsx`, `src/app/charts/BarRows.tsx`, `src/app/charts/Columns.tsx`
- Modify: `src/design/theme.ts`
- Test: `src/app/charts/geometry.test.ts`

**Interfaces:**

```ts
// geometry.ts
export type Point = { x: number; y: number | null }
/** At most `most` points, each the mean of its bucket. A bucket of nulls stays null, so the line breaks. */
export function thin(points: readonly Point[], most: number): Point[]
export function ticks(min: number, max: number, count: number): number[] // round numbers
export function nearest(points: readonly Point[], x: number): Point | null
// theme.ts, checked for color blindness against the panel color
export const chart = { rider: '#EE6557', compare: '#4E9BE8', reference: '#B9ACC9', grid: '#39294B' } as const
// LineChart.tsx
type Series = { points: Point[]; tint: string; dashed?: boolean }
type Props = { series: Series[]; height: number; yTicks: number[]; formatX: (x: number) => string; formatY: (y: number) => string; bands?: { from: number; to: number }[]; marks?: { x: number; y: number; label: string }[]; area?: Point[]; readout?: (x: number) => string; label: string }
```

- Lines are rotated `View`s, as in `CourseMinimap`. Use at most 150 points a line. Measure the width with `onLayout`.
- `readout` shows while dragging, or pointing with a mouse. A vertical drag must still scroll the page.
- `label` is the screen reader's summary of the chart, such as "Power: average 206 W, highest 338 W".
- [ ] **Step 1: Write the failing tests:** `thin` keeps a gap as a gap and returns short input unchanged. `ticks(0, 338, 4)` is `[0, 100, 200, 300]`. `nearest` skips nulls.
- [ ] **Step 2: Run** `npx jest src/app/charts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run it again. Expected: PASS.
- [ ] **Step 4: Commit** `Add line, bar and column charts`

### Task 11: The new summaries

**Files:**
- Create: `src/app/RideDetail.tsx`, `src/app/rideDetailData.ts`
- Modify: `src/app/SummaryScreen.tsx`, `src/app/RaceSummaryScreen.tsx`, `src/app/RouteSummaryScreen.tsx`, `src/app/RampSummaryScreen.tsx`, `src/app/SavedRideSummary.tsx`, `src/app/RideHistoryScreen.tsx`, `src/app/repPanels.tsx`, `App.tsx`, `GLOSSARY.md`
- Test: `src/app/rideDetailData.test.ts`

**Interfaces:**
- Consumes: `SavedRide`, `bestLapView`, `describeMilestone`, `loadChart`, the chart views.
- Produces:

```ts
// rideDetailData.ts
export type SplitRow = { label: string; planWatts: number | null; seconds: number; averageWatts: number | null; averageHeartRate: number | null; place: number | null }
export function challengeRows(chart: RideChart): SplitRow[]
export function lapRows(chart: RideChart, lapTimes: readonly number[], runUpSeconds?: number): SplitRow[]
/** The rider's own hard moves in a Race: 10 s or more at 130% of FTP or above, outside the last 30 s. */
export function riderAttacks(chart: RideChart, ftp: number): { t: number }[]
export function climbRows(entry: RideEntry, past: readonly RideEntry[]): (ClimbTime & { slope: number; best: number | null })[]
export function bestCurve(past: readonly RideEntry[], finishedAtMs: number): Peaks // the last 90 days
```

- Each summary takes `saved: SavedRide | null` and shows its result and Rep at once. The detail panels appear when `saved` arrives.
- `RideHistoryScreen` builds the same `SavedRide` from its loaded Rides and `loadChart`, so old and new Rides use the same screen.
- Panel order, own charts and tables follow the spec's "The summary". Layout and wording follow the approved mockups.
- When there is no chart: numbers and no charts, plus "The charts for this Ride aren't on this device." if `numbers` is present. If `numbers` is also absent, show today's summary.

- [ ] **Step 1: Write the failing tests:**
  - `challengeRows` splits by `challenge` and `recovery` moments, and a pause inside a Challenge doesn't shift the next one.
  - `lapRows` gives each lap its own average watts and its place at the lap's end, with and without a run-up.
  - `riderAttacks` finds one 12 s effort at 140%, ignores 8 s, and ignores the final sprint.
  - `climbRows` compares only with past Rides on the same `road`.
- [ ] **Step 2: Run** `npx jest src/app/rideDetailData.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the data functions, and run it again. Expected: PASS.
- [ ] **Step 4: Build the screens.** Add Load, Intensity, Weighted power, Milestone and Best lap to `GLOSSARY.md`.
- [ ] **Step 5: Check in the web build** at 375 px and 1280 px wide, with saved Rides seeded in a scratch script from the `backupRealRides.test.ts` builders:
  - all four Ride types, fresh and from history
  - no strap, on pads, and an old Ride with no chart
  - a new best lap, a slower lap, and a first time on a course
- [ ] **Step 6: Commit** `Show milestones, charts and the best lap comparison after a Ride`

---

# PR 3: Records Hall and on-screen changes

Branch from PR 2.

### Task 12: Progress in the Records Hall

**Files:**
- Create: `src/app/progress.ts`
- Modify: `src/app/RecordsHallScreen.tsx`
- Test: `src/app/progress.test.ts`

**Interfaces:**

```ts
export function weeklyLoad(rides: readonly RideEntry[], now: Date, weeks?: number): { monday: string; load: number }[] // 8 by default, oldest first, empty weeks as 0
export function totals(rides: readonly RideEntry[], now: Date): Record<'month' | 'year', { seconds: number; meters: number; rides: number }>
export type PowerBest = { seconds: PeakSeconds; days90: { watts: number; ride: RideEntry } | null; allTime: { watts: number; ride: RideEntry } | null }
export function powerBests(rides: readonly RideEntry[], now: Date): PowerBest[]
export function nextMilestones(rides: readonly RideEntry[]): { kind: 'distance' | 'rideCount'; value: number; target: number }[]
```

Weeks and months use the device's local time. Distance is `virtualDistanceMeters`. Export the marks lists from `milestones.ts` and use them here too.

- [ ] **Step 1: Write the failing tests:** a Ride at 23:30 on Sunday and one at 00:30 on Monday fall in different weeks. An empty week is 0. Pad Rides count nowhere. 412 km gives a target of 500, and 1,000 km gives 2,000. Each power best names the Ride that set it.
- [ ] **Step 2: Run** `npx jest src/app/progress.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and run it again. Expected: PASS.
- [ ] **Step 4: Add the panels** from the mockup, below Club progress. Each best opens its Ride. Without any numbers yet, show "Finish a Ride on your trainer to see your progress."
- [ ] **Step 5: Commit** `Show weekly Load, best power and next milestones in the Records Hall`

### Task 13: Watts, heart rate and callouts during the Ride

**Files:**
- Create: `src/app/peakWatch.ts`, `src/app/useRideRecords.ts`
- Modify: `src/app/RaceScreen.tsx`, `src/app/RouteRideScreen.tsx`, `src/app/RideScreen.tsx`, `src/app/lapTimeBanner.ts`, `App.tsx`
- Test: `src/app/peakWatch.test.ts`, `src/app/lapTimeBanner.test.ts`

**Interfaces:**

```ts
// peakWatch.ts: durations of 60 s and longer
export type PeakCallout = { seconds: PeakSeconds; watts: number }
export function createPeakWatch(bests: Peaks): {
  /** Once per ridden second. Returns a callout once the effort is over. */
  hear(watts: number | null): PeakCallout | null
  /** A pause or lost connection. */
  break(): void
}
// useRideRecords.ts
export function useRideRecords(pending: Promise<void>, course?: RaceTrackId): { peaks: Peaks; bestLapSeconds: number | null } | undefined
// lapTimeBanner.ts
export function lapBannerText(lap: number, seconds: number, averageWatts: number | null, best: number | null | undefined): string // "Lap 2 · 3:33.0 · 246 W · +6.6 s"
```

- `peaks` holds the 90-day bests, and is empty until three trainer Rides have some. `undefined` means still loading, so nothing is called out.
- An effort is over when the rolling average falls below 97% of its best. If several durations end together, show only the longest. Each duration shows at most once every 5 minutes.
- Race top row: Position, Watts, Heart rate, Lap. Leave out Heart rate without a reading. The Route Ride adds "· 161 bpm" to its distance chip.
- The callout stays 4 s: "★ Best 5 min in 90 days · 281 W". It is hidden while a Speed Trap card or pause menu is up. In a structured Ride it waits for Recovery or the cool-down.
- Route Rides with two or more laps get the lap banner. Both banners follow `profile.lapTimeDisplay`. `RaceScreen` stops loading the course best itself and uses `useRideRecords`.

- [ ] **Step 1: Write the failing tests:**
  - With a 60 s best of 300 W: 70 s at 320 W, then 100 W, gives exactly one callout of 320 W, after the drop.
  - 40 s at 320 W, a break, 40 s at 320 W: none.
  - `bests` without a 60 s value: none for 60 s.
  - The banner leaves out unknown watts and an unknown best, and shows "−1.8 s" for a faster lap.
- [ ] **Step 2: Run** `npx jest src/app/peakWatch.test.ts src/app/lapTimeBanner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and run it again. Expected: PASS.
- [ ] **Step 4: Check in the web build** at 375 px and 1280 px: a Race with the Speed Trap card up, a Route Ride with laps, and a structured Ride into Recovery. Nothing may overlap the top row or the pads.
- [ ] **Step 5: Commit** `Show watts, heart rate and best efforts during a Ride`

## Not planned

- A rider's own Attack is worked out from their watts after the Race. The Race itself only tracks rivals' Attacks.
- The three advisories in Expo's build tools stay, as the spec accepts.
