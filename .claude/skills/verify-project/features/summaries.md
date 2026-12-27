# Ride summaries and Delete this Ride

Use the harness with its sample Rides, the fake trainer and strap (`pair()`).

## Summaries

A panel shows only when the Ride has something for it. Finish one of each, with `setSpeed(60)`:

1. **Every trainer Ride**: riding time, average power and work, weighted power from 10 minutes, power and heart rate charts, time in zones, the power curve against your last 90 days, and **Download FIT**.
2. **Training Ride**: the Plan drawn over the power chart with Challenges shaded, and a table of Challenges with their Grades.
3. **Race** on a course ridden before: the result table, **Best lap** against your best with the time through the lap, the gap to the leader and the lap table.
4. **Route Ride** of two laps: **Best lap**, elevation and speed, laps and climbs.
5. **Ramp Test** (`trainer.maxWatts = 310` ends it): the measured FTP and its change.
6. **Milestones**: set `trainer.watts` far above the samples for over a minute in a Ride. The gold panel lists the new bests, three at first, then **Show all**.
7. **Race on the pads** (in a `--pads` export, no `pair()`, choose **Use on-screen pads**, and hold PEDAL with `key('Space')` until the finish): the result and lap table only, with no Milestones, key numbers or charts.

Open a finished Ride again from Records Hall → **Ride history**: the same panels show. The oldest samples say they were saved before full summaries.

## Delete this Ride

1. Open the newest sample (the Ramp Test) from Ride history → **Delete this Ride**. A warning says what goes and that Rep and Chain stay.
2. **Keep it** changes nothing.
3. Delete again → **Delete Ride**. You are back on Ride history without it.
4. `rides()` is one shorter and `files()` has lost its FIT and chart files. `profile()` has the same `rep` and `chain`, and its Achievements stay unlocked.
5. Reload: it is still gone.
6. Open a Ride from a Records Hall best instead and delete it: you return to the Records Hall, and the bests and totals it held have changed.
