# Speed Trap cues

Verifies #76. Needs a build with the Unity scene. The on-screen pads are enough (a `--pads` export or a development build); no trainer is needed. All but the last section can run in the web build.

## Route Ride

1. In Settings, turn on **Speed Trap sounds** and set a volume. Letting go of the slider plays a sample.
2. Start a Route Ride on Sizzle for two Laps. Hold PEDAL.
3. At each trap, the card shows the target speed, then a countdown, then "stop pedaling". Let go there: it says the speed is good, and a green badge follows the corner.
4. Hold PUSH through the next trap. The badge is red, and the Dog stays in view for the whole Spill.
5. Where traps are close together, the badge for one trap and the card for the next show at the same time.
6. In the second Lap every trap warns again.

## Mute and restart

A Route Ride only has a pause menu with a trainer, so use the web harness's fake one.

1. Pause, turn off **Speed Trap sounds** and resume. Later traps make no sound, and the card is unchanged.
2. Pause, turn it on again and resume. The next cue plays.
3. Mute, finish the ride, and relaunch the app. The pause menu and Settings still show the sounds off, with the same volume.

## Race

1. Race on Sizzle. The card, badge and pause menu switch work as above, and rivals' traps make no sound.
2. Pause at a warning, wait, and resume. No earlier sound plays.
3. Mute during the Race and finish it. The sounds are still off on the next ride.

## Reduce Motion

1. Turn on Reduce Motion with the sounds off, and ride through a trap. Each state still differs by words, symbol and color, and nothing flashes or grows.
2. Turn it on while the sign is flashing. The sign goes steady red.

## Real iPhone only

Silent Mode with voice commands off and on, music playing during a ride, a phone call at a trap, and a trainer. The simulator has none of these.
