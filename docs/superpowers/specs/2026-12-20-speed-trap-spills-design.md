# Speed Trap Spills

Approved 2026-12-20.

## Why

A Speed Trap taken too fast added seconds to the clock, so the first across the line could lose to someone behind them. That spoils racing the NPCs. A mistake should cost road position at once, and the first across the line should win.

## What happens

| Over the target | Spill | Effect |
|---|---|---|
| up to 1 km/h | none | cleared |
| to 6 km/h | Fishtail | drops well below the corner's target speed |
| to 12 km/h | Spinout, a full 360 | almost stops |
| to 20 km/h | Wipeout | stops, lies there, remounts |
| more | Wipeout plus a bike issue: flat tire or dropped chain | stopped until 15 s of repair are done |

- A repair only counts below 15% FTP and, on a trainer that reports cadence, at zero cadence. Pedaling pauses it, and the screen says to stop.
- The rider and the NPCs follow the same rules, in Races and Route Rides.
- A rider who is down gives no Draft, blocks nobody, and is drawn at the side of the road.
- No Time Penalties anywhere. Saved bests and history stay as they are.
- A Spill must always cost more time than braking for the corner.
- The trainer gets a flat road while the rider is down, also during Autopilot, which picks up afterwards with the watts it was based on.
- Animations are poses in code, like the Signature moves. Reduce Motion shows calm ones without spinning.

## Approaches

- **Spills in the shared simulation (chosen).** Distance is the only score, and both modes and all riders get it from one place.
- **Only slow the rider down.** Simplest, but every mistake feels the same.
- **Turn the penalty into a fixed stop.** Loses the sense of how fast the corner was taken.

## Left to the builder

Exact durations, the poses, and which of the two bike issues happens. The issue follows from the corner speed's digits, so the same Race always replays the same way.
