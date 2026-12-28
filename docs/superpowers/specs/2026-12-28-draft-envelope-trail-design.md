# Draft envelope trail

## Intent

In a Race, show the rider when they are in a Draft. The trail of the rider in front splits and passes down both sides of the rider behind, like a pocket of air.

## Goals

- You can tell at a glance, from the chase camera, that you are in a Draft.
- It works both ways: a rival's trail wraps your Dog, and your Trail wraps a rival drafting you.
- It fades in and strengthens with the watts the Draft saves.

## Non-goals

- No change to how the Draft works.
- No new Trail items, art or thumbnails.
- No envelope between two rivals.

## Anti-goals

- It covers the Dog, the road ahead or a corner.
- It shows when there is no Draft, or is missing when there is one.

## Approaches

| Look | Trade-off |
| --- | --- |
| **Envelope (picked)** | Readable from behind, keeps the Dog and road clear. |
| Spiral | Flashier, but busier and can hide corners. |
| Single loop | Cleanest, but looks less like the leader's trail. |

Picked by the user.

For the build there is one sensible way: extend the Unity trail (`TrailEffect`). A separate overlay in React Native can't follow the riders in the 3D scene.

## Design

- Rivals get a plain trail in their own tint.
- While a rider behind is drafting, the leader's trail runs as two strands from the leader's rear wheel, past both sides of the follower, and carries on straight back behind them without closing in. It follows the road through bends.
- The leader is the nearest rider ahead in line. A rider who is out wide is not wrapped, and leads only once clear ahead, as in the Race simulation. A rider in a Spill neither leads nor is wrapped.
- Only the pair directly in line is joined. In a line of three or more, this applies to each pair that includes you.
- Your Trail keeps its own style behind you. Its envelope strands use the Trail's color.
- Strength comes from the Draft the race simulation already works out, sent to Unity with each frame. This covers the Slipstream Card's longer reach and both riders' Stats, which distance alone would miss.
- The existing wind streaks stay.
- With reduced motion on, the envelope still shows, without animation, because it carries information.

## Left to the builder

Strand width, spread, brightness and fade time. Tune them in the web build in Chrome.

## Verification

Run a Race in the web build. Check both directions, a bend, moving out wide, a Spill, a Slipstream Card and reduced motion.
