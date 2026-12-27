# Race field size

Verifies #78. Runs in the web build with the on-screen pads, which the development server has. Start the server with `EXPO_PUBLIC_RACE_LAB=1` to get the rider and seed controls in Race setup. Frame rate is a separate check on physical phones: [race-field-size.md](../../../../docs/race-field-size.md).

Run each with 4 and with 10 riders on the same seed, on Furnace District and on Crit, in 3D. Then run Crit in 2D: rename `public/unity/race.json` and reload.

1. Set the browser viewport to 390 × 780 CSS pixels. In Race setup, pick the course, rider count and seed, one lap and no warm-up.
   Before pressing **Race**, verify the actual viewport size, the checked radio in the **Track** group and the displayed **Riders** value against the planned run. Wait for the track wheel to settle and verify the selection again if you adjust it. A course name appearing in the wheel only shows that it is available.
   Record the observed viewport, course and rider count in the run evidence. If any value differs, correct the setup and repeat the checks before starting. Apply this preflight to every run, including the Hairpin Hill grid and the 2D fallback. For the normal build in step 6, verify the viewport and track before starting, then confirm the four-rider field at the countdown because the **Riders** control is hidden.
2. During the countdown, every rider has their own place on the road behind the line. Repeat on Hairpin Hill, which is not a loop.
3. Ride. The position reads "of" the chosen field. The leaderboard shows the leader, you and the riders nearest you in at most five rows, and covers no controls.
4. Finish. The summary lists every rider once, in time order, and your place matches it.
5. Home and Ride history show the same place "of" the same field.
6. Start the server without the variable. The two controls and the readout are gone, and a Race has four riders.
