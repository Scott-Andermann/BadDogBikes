# How many riders a Race has

A Race has four riders: the rider and three rivals. The code supports four to ten (`raceTuning.fieldSize`, `leastField` and `mostField` in `src/racing/raceSim.ts`).

**Why four:** the target is the largest field, up to ten, that holds 60 fps on a mid-range iPhone and a mid-range Android phone ([#78](https://github.com/Scott-Andermann/BadDogBikes/issues/78)). Nobody has measured ten riders on a phone yet, so the default has not moved.

**What passes:** at least 58 fps on average and no frame over 33 ms, outside loading, on both phones.

To change the default, set `raceTuning.fieldSize`. The setup text, leaderboard, results and Rep follow it.

## Measure on a phone

Use the same phone, build, course and seed for both field sizes. Don't use a simulator, the web build or a development build: their numbers don't count.

1. Build the Unity scene ([unity-build.md](unity-build.md)), then a release build in test mode:

   ```sh
   EXPO_PUBLIC_RACE_LAB=1 npx expo run:ios --device --configuration Release
   EXPO_PUBLIC_RACE_LAB=1 npx expo run:android --device --variant release
   ```

   The test build uses the rider's own save. Races ridden in it earn Rep and appear in Ride history.
2. In Race setup, pick the course, the number of riders (4 to 10, for every build) and a seed. The seed control only exists in test mode. Set the warm-up to 0:00 and turn off Low Power Mode.
3. Ride the whole Race. Try to stay in the pack, because riders out of sight cost less to draw.
4. Write down the readout. It stays on screen after the finish until you quit the Race.
5. Repeat at four and ten riders on Furnace District (a Region track) and on Crit (a Route with Speed Traps and scenery). Let the phone cool between runs.

The readout counts only the Race itself: not loading, the countdown, a pause or the roll-out. A single missed screen refresh at 60 Hz takes 33.3 ms, so it counts as a frame over 33 ms.

## Phone results

| Phone and OS | Build | Course | Seed | Riders | fps | Worst frame | Over 20 ms | Over 33 ms | Sim per step | Bridge per message |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Not measured yet | | | | | | | | | | |

If ten riders miss the target, try the sizes between, and open an issue for whichever cost is over budget.

## What is known without a phone

Measured on 2026-12-22 on a Mac with Node, over 50 seeds per row. The scripted rider sits on wheels and sprints at the end (`tactical` in `src/racing/riders.ts`), and brakes for Speed Traps. Everyone rides starter gear.

| Course | Wins with 4 | Wins with 10 | Mean place with 4 | Mean place with 10 |
| --- | --- | --- | --- | --- |
| Region track, 10 km | 11 of 50 | 1 of 50 | 2.6 | 8.3 |
| Hairpin Hill, once | 27 of 50 | 0 of 50 | 1.6 | 5.9 |
| Sizzle, 3 laps | 2 of 50 | 0 of 50 | 3.3 | 8.0 |
| Crit, 3 laps | 13 of 50 | 11 of 50 | 2.1 | 3.1 |
| Summit Speedway, 3 laps | 34 of 50 | 18 of 50 | 1.4 | 3.0 |

- **Ten riders are much harder to beat**, most of all on a Region track. Rivals are not slowed down to make up for it ([ADR 0008](adr/0008-a-race-has-no-plan.md)), so look at these numbers again before raising the default.
- **The sim is not the bottleneck.** A step takes 0.002 to 0.006 ms with four riders and 0.005 to 0.010 ms with ten, and there are ten steps a second.
- Every rider finished with a valid place in all 500 Races.
- A single file of ten is about 31 m long. Riding two abreast is [#105](https://github.com/Scott-Andermann/BadDogBikes/issues/105).

## Two-wide drafting comparison (#105)

Each row uses the same 50 seeds (0–49) in both modes, with the same tactical rider
and standard Race traits. The Region simulation runs for 10 km. Crit runs for
three laps with a 250 W FTP and a 75 kg rider. The script eases off at each
braking point until the rider is slow enough. Both modes use the current sim
and Speed Trap rules.

| Course | Riders | Single-file wins | Two-wide wins | Single-file mean place | Two-wide mean place | Single-file mean time | Two-wide mean time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Region, 10 km | 4 | 11/50 (22%) | 14/50 (28%) | 2.60 | 2.32 | 704 s | 708 s |
| Region, 10 km | 10 | 1/50 (2%) | 0/50 (0%) | 8.30 | 8.10 | 691 s | 699 s |
| Crit, 3 laps | 4 | 12/50 (24%) | 21/50 (42%) | 2.02 | 2.06 | 659 s | 684 s |
| Crit, 3 laps | 10 | 5/50 (10%) | 7/50 (14%) | 3.44 | 3.82 | 658 s | 682 s |

Every rider finished all 400 Races. No active riders overlapped at the 10 Hz
simulation steps in the two-wide runs, and none came to a stop after the
start. Times are the scripted rider's; the rivals slow by about as much.
The Crit win rates are for this scripted rider and course.
