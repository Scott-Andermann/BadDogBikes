# In-Ride callouts

Use the harness with its sample Rides. Catch each notice with `freezeAt`: `'★ Best'` or `'Lap 1 ·'`.

## Power best

Needs a trainer, and a best in the last 90 days to beat. Efforts of a minute and longer are called.

1. Pair, start a Route Ride on Barricade, set `trainer.watts = 600` for over a minute of the app's time, then 150. Once the effort is over, "★ Best 1 min in 90 days · 600 W" shows at the bottom. A Race does the same.
2. In a Training Ride, do the same from the start of a Challenge (the top row reads "vs" and the rival's name). Nothing shows during the Challenge; the callout comes in Recovery or the cool-down, and may be for a longer effort than the one you rode, such as 5 min.
3. On the on-screen pads (`npm run web:harness -- --pads`) there is no callout.

## Lap banner

1. Pair, and ride Barricade with two laps. After lap 1 the banner has the lap number, time, average watts and the gap to your Best lap.
2. A Race shows it too. On the pads (a `--pads` export) it has the lap number and time only.
3. A Route Ride of one lap has no banner.
4. Settings → **Race lap-time banner**: **Off** shows none, and **Personal bests only** shows none for a lap slower than your best.
