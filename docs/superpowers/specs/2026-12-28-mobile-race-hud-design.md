# Mobile race HUD

Approved 2026-12-28.

## Intent

On a phone the elevation profile is too small inside the course map, and the speaker button sits on screen for the whole effort. Give the profile the bottom of the screen and move sound into the pause menu.

## Scope

Race and Route Ride. Training Rides keep their map as it is.

## Design

- A screen is compact when its shorter side is under 600 px, so phones in both orientations.
- On a compact screen the course map has no elevation profile. The profile is its own strip, about 76 px tall, across the full width at the bottom edge. Banners, cards and pads sit above it.
- The strip is grade coloured, with the rider's dot and the rivals' dots in their colours. On a Route Ride the Ghost is the rival.
- The strip has its own show/hide button under the map's, or beside it when the screen is short (a phone held sideways). The two are independent. Neither is remembered: both start shown.
- The strip hides while paused, like the other bottom controls.
- A screen that is not compact keeps the profile inside the map, now with rival dots too, and has no strip.
- The floating speaker button is removed at every size. The Race pause menu already has the Speed Trap sounds switch; the Route Ride pause sheet gets one.

## Approaches

1. **Split the profile out of the course map component** (picked). Map and strip share the drawing code.
2. Write a separate strip in each ride screen. Less change to the map, but two copies of the profile drawing.

## Left to the builder

Component names, spacing and the exact button labels.
