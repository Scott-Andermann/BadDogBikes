# Overdrive: a track ridden at twice the speed

## Intent

Try a high-adrenaline feel: the Dog gets round the track twice as fast as the rider really rides, with
nothing made bigger or smaller.

## Goals

- A new Route, Overdrive: 1.61 km flat loop, 12 m wide, Crit's `race-night` styling.
- Four corners: a heavy-braking hairpin (20 km/h), a 90° right, a 90° left and a long 180°.
- About 90 s a lap.
- It shows as "Overdrive 2×" wherever its name appears.
- The Dog covers 2 m of track for each 1 m ridden, in Route Rides and Races, rivals and Ghost included.
- Recorded data is what was ridden: speed, watts, time, distance, ride file, totals, Rep and Achievements.

## Not in this work

Speeding up other tracks, Region Rides, or a speed setting in the app.

## Approaches

| Approach | Trade-off |
|---|---|
| **A. The track says how far a ridden meter goes (chosen)** | Speed and watts stay real. Every move along the road, and every distance that gets recorded, has to use the factor. |
| B. Run the Ride clock at 2× | Tiny change, but lap times, repairs, cards and the trainer's brake run at the wrong speed, and recorded speed changes twice as fast as ridden. |
| C. Give the rider twice the speed | Records speeds nobody rode. |

## How

- `assets/scenery/route-overdrive.json` holds `"travelScale": 2`. The importer copies it into
  `layout.json` and lengthens the painted Braking Zone by it. A Route without it is unchanged.
- Track distances (positions, map, lap length, distance left, gaps in meters) stay track meters.
  Speeds stay ridden speeds, including corner targets.
- Distance that is recorded or rewarded is track meters divided by the factor. One lap records about
  0.81 km.
- Traffic rules in a Race work in track meters per second.

## Done when

The importer reports one Speed Trap of 20 km/h; a simulated lap at 90% of 250 W takes about
90 s; a Ride on Overdrive records half the track distance at the real speed; other Routes ride exactly
as before; screenshots around the lap look right.
