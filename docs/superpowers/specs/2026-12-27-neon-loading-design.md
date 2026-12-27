# Neon bike loading screen

## Intent
While the 3D stage loads on Home and Garage, the stand-in (a dog portrait with a bike pasted over it) looks bad. Replace it with a neon bike that draws itself and then fades into the live scene.

## Behavior
- Wheels draw first, both together. Then one pen draws the rest: fork, handlebar, top tube, saddle, seat tube, chain stay, seat stay, down tube, pedal. It never visibly pauses on a line already lit.
- A dim, unlit tube of the whole bike shows underneath.
- Web: the drawing follows the download share; complete when the download is.
- Phone (no share reported): draws over 3 s. A web download of unknown size draws over 8 s.
- Once drawn, the sign pulses until the scene is ready, then fades out over 0.4 s.
- Reduced motion: the finished bike, no drawing, pulse or fade; a known download share is written beside "Warming up…".
- Home and Garage hide the top "Loading the 3D scene…" line; the drawing is the progress bar, also for screen readers. Failure notices stay.
- When 3D fails or is unavailable, the dog-and-bike picture shows, unchanged.

## Non-goals
No change to Unity, the Race or Ride screens, or the failure picture. No new dependency, so it can ship as an OTA update.

## Approaches
1. `react-native-svg`: real stroke drawing; needs a new native build.
2. **Picked:** plain Views. The bike is straight lines and circles (as polygons), so each segment is one View that scales from its start on the native driver.
3. A video or Lottie file: cannot follow real progress without more work.
