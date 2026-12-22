# Race field size

Verifies #78. Runs in the web build with the on-screen pads. Start the server with `EXPO_PUBLIC_RACE_LAB=1` to get the rider and seed controls in Race setup. Frame rate is a separate check on physical phones: [race-field-size.md](../../../../docs/race-field-size.md).

Run each with 4 and with 10 riders on the same seed, on Furnace District and on Crit, in 3D. Then run Crit in 2D: rename `public/unity/race.json` and reload.

1. In Race setup, pick the riders and a seed, one lap and no warm-up. Start.
2. During the countdown, every rider has their own place on the road behind the line. Repeat on Hairpin Hill, which is not a loop.
3. Ride. The position reads "of" the chosen field. The leaderboard shows the leader, you and the riders nearest you in at most five rows, and covers no controls.
4. Finish. The summary lists every rider once, in time order, and your place matches it.
5. Home and Ride history show the same place "of" the same field.
6. Start the server without the variable. The two controls and the readout are gone, and a Race has four riders.
