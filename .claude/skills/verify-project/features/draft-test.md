# Draft test

Verifies #117. Runs in the web build with the on-screen pads. Start or export with `EXPO_PUBLIC_RACE_LAB=1`.

1. In Race setup, pick **Draft test: On the wheel** and start. After a 10 s countdown there is one pacer just ahead, no warm-up and no cards.
2. Hold **PEDAL** for 2 minutes. Gap stays at 3.4 m, km/h at about 37.1, Draft at 30% and Power near 0.86 × FTP.
3. The results list the run with its averages: the same Watts, km/h, Gap and Draft as were on screen in the last minute. **Copy results** puts the same rows on the clipboard, tab separated.
4. **Ride: Alone**: the gap starts at 20 m and Draft at 0%. **Ride: Drop back**: stop pedaling, and the gap passes 13.2 m with Draft at 0%. The results then list all three runs, numbered. Hold **PEDAL** with the pointer until one run ends, then release: the next run starts at 0 W with the pad up.
   Ride **On the wheel** again: the results keep the first attempt and add the second under the next number.
5. Block the clipboard (deny the site's clipboard permission, or make `navigator.clipboard.writeText` reject), then press **Copy results**: "Couldn't copy" shows, and the rows can still be selected. Allow it again and press once more: "Copied." shows.
6. **Done** returns Home. Ride history and Rep are as before the journey.
7. With a fake Web Bluetooth trainer, disconnect during a run: "Trainer disconnected" shows and the clock stops. Reconnect, press Resume and the run goes on.
8. Run it again with the Unity build and with the 2D fallback.
9. Start without the variable: Race setup has no **Draft test** and a Race starts as before.
