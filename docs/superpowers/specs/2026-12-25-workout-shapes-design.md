# Workout shapes for Training Rides

## Intent

Every Challenge in a Training Ride has the same length and power target, so a 60-minute VO2 Max Ride is the same interval eight times. Rides should vary, and the rider should see the whole Ride before starting it.

## Approaches

1. **Workout shapes (picked).** Each Ride follows one of a few designed patterns. Varied, and the total work stays predictable.
2. **Fully random intervals.** Less predictable, but some Rides would be much harder than others by luck.

## Design

**Shapes.** Three, replacing today's equal intervals (there is no Steady shape):

| Shape | Power across the Ride | Needs |
|---|---|---|
| Pyramid | rises to the middle, then falls | 3 or more Challenges |
| Ladder | rises every Challenge, so the Boss is the hardest | 2 or more |
| Mixed | shuffled harder and easier | 2 or more |

A shorter Challenge is harder and a longer one easier.

**Numbers.** Each Challenge has a level from -1 (easiest) to 1 (hardest).

- Length is in proportion to `1 - 0.4 × level`, scaled so the Challenges add up to the same total time as today.
- Power is today's Depth target plus `swing × level`, shifted so the time-weighted average equals today's target.
- Swing in % of FTP: Endurance 3, Threshold 5, VO2 Max 7. Endurance stays inside zone 2; near that ceiling its swing narrows so the average still holds.

Example, VO2 Max, 60 minutes, Depth 1, Ladder: from 6:18 at 102% down to 2:42 at 116%. At Depth 8 the last one is about 123%.

**Choosing the shape.** It follows from the profile's ride count, the same seed the Ride already uses. The shapes take turns as the count advances (other kinds of Ride may advance it too, so a shape can occasionally repeat); backing out and returning does not change it. Mixed order comes from the same seed.

**Depth.** Unchanged: 1% of FTP per Depth, up to the same caps. For a given shape and seed, a deeper Ride is never easier.

**Preview.** On the Training Ride setup page, under Ride length: the shape's name and a bar chart of the whole Ride (warm-up, Challenges, recoveries, cool-down), bar width by time and height by power, with each Challenge's length and watts listed. It updates when the Level Type or length changes. It shows the full-length Plan, including in demo mode.

**Unchanged.** Ride lengths, Challenge count, recoveries, warm-up, cool-down, Rep, Compliance, rivals and the Map.

## Non-goals

- Longer intervals or more of them at deeper Depths.
- Shapes unlocked by Depth.
- Picking or re-rolling the shape.
- Changes to Races, Route Rides or the Ramp Test.

## Security

No new dependencies, permissions, stored data or outside input. Trainer targets still derive only from FTP and these constants.

## Tests

On the Plan Builder, for every Level Type, length and shape: total time matches the chosen length, average Challenge power matches today's target within rounding, a deeper Depth is never easier, and Endurance stays in zone 2.
